import {
  CAR_FREE_QUESTIONS,
  type CarFreeAnswers,
  DEFAULT_CAR_FREE_ANSWERS,
  parseCarFreeQuery,
} from "./car-free-check-engine";

export type CarFreeViewMode = "intro" | "quiz" | "result";
export type CarFreeResultKind = "personal" | "sample";

export interface CarFreeFlowState {
  readonly mode: CarFreeViewMode;
  readonly resultKind: CarFreeResultKind;
  readonly currentStep: number;
  readonly draftAnswers: Partial<CarFreeAnswers>;
  readonly completedAnswers: CarFreeAnswers;
}

export interface CarFreeStepResult {
  readonly state: CarFreeFlowState;
  readonly completed: boolean;
}

export interface CarFreeAnswerDisplayItem {
  readonly id: keyof CarFreeAnswers;
  readonly shortLabel: string;
  readonly label: string;
}

export const SAMPLE_CAR_FREE_ANSWERS: CarFreeAnswers = DEFAULT_CAR_FREE_ANSWERS;

/**
 * URL クエリ文字列から初期画面状態を生成する。
 * 明示的な回答パラメータがある場合は結果画面を直接開き、それ以外は初期画面を返す。
 */
export function createInitialFlowState(search: string): CarFreeFlowState {
  const parsed = parseCarFreeQuery(search);
  if (parsed.hasExplicitQuery) {
    return {
      mode: "result",
      resultKind: "personal",
      currentStep: 0,
      draftAnswers: {},
      completedAnswers: parsed.answers,
    };
  }
  return {
    mode: "intro",
    resultKind: "personal",
    currentStep: 0,
    draftAnswers: {},
    completedAnswers: { ...DEFAULT_CAR_FREE_ANSWERS },
  };
}

/**
 * 5問の Q&A 診断を未選択の1問目から開始する状態へ遷移させる。
 */
export function startQuiz(state: CarFreeFlowState): CarFreeFlowState {
  return {
    ...state,
    mode: "quiz",
    currentStep: 0,
    draftAnswers: {},
  };
}

/**
 * 代表的な条件による結果サンプル表示へ遷移させる。
 */
export function openSampleResult(state: CarFreeFlowState): CarFreeFlowState {
  return {
    ...state,
    mode: "result",
    resultKind: "sample",
    currentStep: 0,
    draftAnswers: {},
    completedAnswers: { ...SAMPLE_CAR_FREE_ANSWERS },
  };
}

/**
 * 初期画面へ戻る状態へリセットする。
 */
export function returnToIntro(state: CarFreeFlowState): CarFreeFlowState {
  return {
    ...state,
    mode: "intro",
    resultKind: "personal",
    currentStep: 0,
    draftAnswers: {},
  };
}

/**
 * 全5問の回答が揃っているかを判定する。
 */
export function isDraftComplete(
  draft: Partial<CarFreeAnswers>,
): draft is CarFreeAnswers {
  return CAR_FREE_QUESTIONS.every((q) => draft[q.id] !== undefined);
}

function toCompletedAnswers(
  draft: Partial<CarFreeAnswers>,
): CarFreeAnswers | null {
  if (
    draft.weekdayUsage === undefined ||
    draft.returnTime === undefined ||
    draft.weekendUsage === undefined ||
    draft.transitMode === undefined ||
    draft.frequencyPref === undefined
  ) {
    return null;
  }
  return {
    weekdayUsage: draft.weekdayUsage,
    returnTime: draft.returnTime,
    weekendUsage: draft.weekendUsage,
    transitMode: draft.transitMode,
    frequencyPref: draft.frequencyPref,
  };
}

/**
 * 設問への回答を記録し、次の設問または診断結果画面へ遷移する。
 */
export function answerQuestion<K extends keyof CarFreeAnswers>(
  state: CarFreeFlowState,
  questionId: K,
  value: CarFreeAnswers[K],
): CarFreeStepResult {
  const questionIndex = CAR_FREE_QUESTIONS.findIndex(
    (q) => q.id === questionId,
  );
  if (questionIndex === -1) {
    return { state, completed: false };
  }

  const nextDraft: Partial<CarFreeAnswers> = {
    ...state.draftAnswers,
    [questionId]: value,
  };

  if (
    questionIndex === CAR_FREE_QUESTIONS.length - 1 &&
    isDraftComplete(nextDraft)
  ) {
    const completedAnswers = toCompletedAnswers(nextDraft);
    if (completedAnswers) {
      return {
        state: {
          mode: "result",
          resultKind: "personal",
          currentStep: questionIndex,
          draftAnswers: nextDraft,
          completedAnswers,
        },
        completed: true,
      };
    }
  }

  const nextStep = Math.min(CAR_FREE_QUESTIONS.length - 1, questionIndex + 1);
  return {
    state: {
      ...state,
      mode: "quiz",
      currentStep: nextStep,
      draftAnswers: nextDraft,
    },
    completed: false,
  };
}

/**
 * Q&A の前の設問へ戻る（1問目の場合は初期画面へ戻る）。
 */
export function goToPreviousStep(state: CarFreeFlowState): CarFreeFlowState {
  if (state.mode !== "quiz") {
    return state;
  }
  if (state.currentStep <= 0) {
    return returnToIntro(state);
  }
  return {
    ...state,
    currentStep: state.currentStep - 1,
  };
}

/**
 * 回答済みの設問から次の設問（最終設問かつ全回答済みなら結果画面）へ進む。
 */
export function goToNextStep(state: CarFreeFlowState): CarFreeStepResult {
  if (state.mode !== "quiz") {
    return { state, completed: false };
  }
  const currentQuestion = CAR_FREE_QUESTIONS[state.currentStep];
  if (
    !currentQuestion ||
    state.draftAnswers[currentQuestion.id] === undefined
  ) {
    return { state, completed: false };
  }

  if (state.currentStep === CAR_FREE_QUESTIONS.length - 1) {
    if (isDraftComplete(state.draftAnswers)) {
      const completedAnswers = toCompletedAnswers(state.draftAnswers);
      if (completedAnswers) {
        return {
          state: {
            ...state,
            mode: "result",
            resultKind: "personal",
            completedAnswers,
          },
          completed: true,
        };
      }
    }
    return { state, completed: false };
  }

  return {
    state: {
      ...state,
      currentStep: state.currentStep + 1,
    },
    completed: false,
  };
}

/**
 * 診断結果画面で1つの条件を変更して再判定する。
 */
export function updateCompletedAnswer<K extends keyof CarFreeAnswers>(
  state: CarFreeFlowState,
  questionId: K,
  value: CarFreeAnswers[K],
): CarFreeFlowState {
  return {
    ...state,
    mode: "result",
    resultKind: "personal",
    completedAnswers: {
      ...state.completedAnswers,
      [questionId]: value,
    },
  };
}

/**
 * 5問の回答をラベル付きの表示項目配列へ変換する。
 */
export function formatAnswerItems(
  answers: CarFreeAnswers,
): CarFreeAnswerDisplayItem[] {
  return CAR_FREE_QUESTIONS.map((q) => {
    const selectedValue = answers[q.id];
    const matchedOption = q.options.find((opt) => opt.value === selectedValue);
    return {
      id: q.id,
      shortLabel: q.shortLabel,
      label: matchedOption?.label ?? selectedValue,
    };
  });
}

/**
 * 5問の回答を1行テキストの要約へ整形する。
 */
export function formatAnswersSummary(answers: CarFreeAnswers): string {
  return formatAnswerItems(answers)
    .map((item) => item.label)
    .join(" / ");
}
