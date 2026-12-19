import { describe, expect, it } from "vitest";
import {
  answerQuestion,
  createInitialFlowState,
  formatAnswerItems,
  formatAnswersSummary,
  goToNextStep,
  goToPreviousStep,
  isDraftComplete,
  openSampleResult,
  returnToIntro,
  SAMPLE_CAR_FREE_ANSWERS,
  startQuiz,
  updateCompletedAnswer,
} from "./car-free-check-client";
import {
  CAR_FREE_QUESTIONS,
  DEFAULT_CAR_FREE_ANSWERS,
} from "./car-free-check-engine";

describe("car-free-check client flow", () => {
  it("initializes in intro mode without query or with invalid query, and opens personal result for valid query", () => {
    const emptyInit = createInitialFlowState("");
    expect(emptyInit.mode).toBe("intro");
    expect(emptyInit.resultKind).toBe("personal");
    expect(emptyInit.draftAnswers).toEqual({});

    const invalidInit = createInitialFlowState("?w=invalid&r=bad");
    expect(invalidInit.mode).toBe("intro");
    expect(invalidInit.resultKind).toBe("personal");

    const sharedInit = createInitialFlowState(
      "?w=low&r=any&e=both&t=with_rail&f=high",
    );
    expect(sharedInit.mode).toBe("result");
    expect(sharedInit.resultKind).toBe("personal");
    expect(sharedInit.completedAnswers).toEqual({
      weekdayUsage: "low",
      returnTime: "any",
      weekendUsage: "both",
      transitMode: "with_rail",
      frequencyPref: "high",
    });
  });

  it("starts quiz at step 0 with unselected draft answers and completes on Q5", () => {
    let state = startQuiz(createInitialFlowState(""));
    expect(state.mode).toBe("quiz");
    expect(state.currentStep).toBe(0);
    expect(state.draftAnswers).toEqual({});
    expect(isDraftComplete(state.draftAnswers)).toBe(false);

    const step1 = answerQuestion(state, "weekdayUsage", "daytime");
    expect(step1.completed).toBe(false);
    expect(step1.state.mode).toBe("quiz");
    expect(step1.state.currentStep).toBe(1);
    state = step1.state;

    const step2 = answerQuestion(state, "transitMode", "with_rail");
    expect(step2.completed).toBe(false);
    expect(step2.state.currentStep).toBe(2);
    state = step2.state;

    const step3 = answerQuestion(state, "weekendUsage", "sat");
    expect(step3.completed).toBe(false);
    expect(step3.state.currentStep).toBe(3);
    state = step3.state;

    const step4 = answerQuestion(state, "returnTime", "early1830");
    expect(step4.completed).toBe(false);
    expect(step4.state.currentStep).toBe(4);
    state = step4.state;

    const step5 = answerQuestion(state, "frequencyPref", "low");
    expect(step5.completed).toBe(true);
    expect(step5.state.mode).toBe("result");
    expect(step5.state.resultKind).toBe("personal");
    expect(step5.state.completedAnswers).toEqual({
      weekdayUsage: "daytime",
      returnTime: "early1830",
      weekendUsage: "sat",
      transitMode: "with_rail",
      frequencyPref: "low",
    });
  });

  it("supports going back to previous questions and returning to intro from Q1", () => {
    let state = startQuiz(createInitialFlowState(""));
    state = answerQuestion(state, "weekdayUsage", "commute").state;
    state = answerQuestion(state, "transitMode", "local").state;
    expect(state.currentStep).toBe(2);

    // Cannot skip unanswered Q3
    const blockedNext = goToNextStep(state);
    expect(blockedNext.completed).toBe(false);
    expect(blockedNext.state.currentStep).toBe(2);

    // Go back from Q3 (index 2) -> Q2 (index 1)
    state = goToPreviousStep(state);
    expect(state.mode).toBe("quiz");
    expect(state.currentStep).toBe(1);

    // Answered Q2 allows moving forward with goToNextStep
    const allowedNext = goToNextStep(state);
    expect(allowedNext.completed).toBe(false);
    expect(allowedNext.state.currentStep).toBe(2);

    // Go back all the way to Q1 then intro
    state = goToPreviousStep(state);
    expect(state.currentStep).toBe(0);
    state = goToPreviousStep(state);
    expect(state.mode).toBe("intro");
    expect(state.draftAnswers).toEqual({});
  });

  it("completes via goToNextStep on final step when all 5 draft answers exist", () => {
    let state = startQuiz(createInitialFlowState(""));
    state = answerQuestion(state, "weekdayUsage", "commute").state;
    state = answerQuestion(state, "transitMode", "bus_to_station").state;
    state = answerQuestion(state, "weekendUsage", "both").state;
    state = answerQuestion(state, "returnTime", "evening20").state;
    state = answerQuestion(state, "frequencyPref", "high").state;
    expect(state.mode).toBe("result");

    // Simulate returning to Q5 while all answers are filled in draft
    state = {
      ...state,
      mode: "quiz",
      currentStep: CAR_FREE_QUESTIONS.length - 1,
    };
    const nextResult = goToNextStep(state);
    expect(nextResult.completed).toBe(true);
    expect(nextResult.state.mode).toBe("result");
    expect(nextResult.state.resultKind).toBe("personal");
    expect(nextResult.state.completedAnswers.frequencyPref).toBe("high");
  });

  it("opens sample result, starts fresh quiz from sample, resets to intro, and updates single completed answer", () => {
    const initial = createInitialFlowState("");
    const sampleState = openSampleResult(initial);
    expect(sampleState.mode).toBe("result");
    expect(sampleState.resultKind).toBe("sample");
    expect(sampleState.completedAnswers).toEqual(SAMPLE_CAR_FREE_ANSWERS);

    const quizFromSample = startQuiz(sampleState);
    expect(quizFromSample.mode).toBe("quiz");
    expect(quizFromSample.currentStep).toBe(0);
    expect(quizFromSample.draftAnswers).toEqual({});

    const backToIntro = returnToIntro(sampleState);
    expect(backToIntro.mode).toBe("intro");
    expect(backToIntro.resultKind).toBe("personal");
    expect(backToIntro.draftAnswers).toEqual({});

    const updatedPersonal = updateCompletedAnswer(
      createInitialFlowState(
        "?w=commute&r=evening20&e=both&t=bus_to_station&f=medium",
      ),
      "returnTime",
      "late21",
    );
    expect(updatedPersonal.mode).toBe("result");
    expect(updatedPersonal.resultKind).toBe("personal");
    expect(updatedPersonal.completedAnswers).toEqual({
      ...DEFAULT_CAR_FREE_ANSWERS,
      returnTime: "late21",
    });
  });

  it("formats all 5 Japanese answer labels and summary text accurately", () => {
    const items = formatAnswerItems(DEFAULT_CAR_FREE_ANSWERS);
    expect(items).toHaveLength(5);
    expect(items).toEqual([
      {
        id: "weekdayUsage",
        shortLabel: "平日",
        label: "朝の通勤・通学（6〜9時）",
      },
      {
        id: "transitMode",
        shortLabel: "駅・鉄道",
        label: "バスで松本駅へ出たい",
      },
      { id: "weekendUsage", shortLabel: "土日", label: "土日どちらも使う" },
      {
        id: "returnTime",
        shortLabel: "バスの出発時刻",
        label: "20時ごろに乗りたい",
      },
      {
        id: "frequencyPref",
        shortLabel: "本数",
        label: "時刻表を見て出かけられる（1日8便以上）",
      },
    ]);
    expect(formatAnswersSummary(DEFAULT_CAR_FREE_ANSWERS)).toBe(
      items.map((i) => i.label).join(" / "),
    );
  });
});
