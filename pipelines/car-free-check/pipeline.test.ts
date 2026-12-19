import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { areaCompareDatasetSchema } from "../../src/lib/area-compare-schema";
import { carFreeDatasetSchema } from "../../src/lib/car-free-check-schema";
import {
  buildCarFreeDataset,
  parseRawCarFreeGtfsFeed,
  selectRepresentativeWeek,
} from "./parsers";

describe("car-free-check pipeline", () => {
  it("selects a normal Monday-Sunday representative week avoiding seasonal holidays", () => {
    const octWeek = selectRepresentativeWeek("2026-08-01", "2028-03-31");
    expect(octWeek.startDate).toBe("2026-10-05");
    expect(octWeek.endDate).toBe("2026-10-11");
    expect(octWeek.days).toHaveLength(7);

    const augWeek = selectRepresentativeWeek("2026-08-10", "2026-08-30");
    expect(augWeek.startDate).toBe("2026-08-24");
    expect(augWeek.endDate).toBe("2026-08-30");
  });

  it("normalizes one-way trip counts, extracts terminal return arrivals, and detects weekday-limited/holiday calendars", async () => {
    const rawAreaCompare = await readFile(
      path.resolve("src/data/area-compare.json"),
      "utf-8",
    );
    const areaCompare = areaCompareDatasetSchema.parse(
      JSON.parse(rawAreaCompare),
    );

    const feed = parseRawCarFreeGtfsFeed({
      feedId: "guruttomatsumotobus1",
      feedInfoCsv: [
        "feed_publisher_name,feed_start_date,feed_end_date,feed_version",
        "Matsumoto,20261001,20261031,v1",
      ].join("\n"),
      routesCsv: [
        "route_id,route_short_name,route_long_name",
        "R1,,空港今井線",
        "R2,,信大横田循環線",
        "R3,,入山辺線",
      ].join("\n"),
      stopsCsv: [
        "stop_id,stop_name",
        "S_BT,松本バスターミナル",
        "S_MID,中条",
        "S_TERM,下今井",
        "S_UNI,信州大学前",
        "S_IRI,高原入口",
      ].join("\n"),
      calendarCsv: [
        "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date",
        "WD,1,1,1,1,1,0,0,20261001,20261031",
        "年末年始フル,0,0,0,0,0,1,1,20261001,20261031",
        "TUE_FRI,0,1,0,0,1,0,0,20261001,20261031",
      ].join("\n"),
      tripsCsv: [
        "route_id,service_id,trip_id,trip_headsign,direction_id",
        // Outbound & inbound on R1 (should count as 1 one-way, not 2, and capture terminal return arrival at 下今井)
        "R1,WD,T_OUT1,下今井,0",
        "R1,WD,T_IN1,松本バスターミナル,1",
        // Weekend R1 under 年末年始フル (still active on Sat/Sun!)
        "R1,年末年始フル,T_WK_OUT,下今井,0",
        "R1,年末年始フル,T_WK_IN,松本バスターミナル,1",
        // Circular R2 passing 信州大学前 once outbound and once inbound within the SAME tripId -> 1 one-way
        "R2,WD,T_CIRC1,松本バスターミナル,",
        // Weekday-limited R3 (Tue/Fri only)
        "R3,TUE_FRI,T_LIM1,松本バスターミナル,1",
      ].join("\n"),
      stopTimesCsv: [
        "trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type",
        "T_OUT1,20:00:00,20:00:00,S_BT,1,0,1",
        "T_OUT1,20:15:00,20:15:00,S_MID,2,0,0",
        "T_OUT1,20:40:00,20:40:00,S_TERM,3,1,0",
        "T_IN1,07:10:00,07:10:00,S_TERM,1,0,1",
        "T_IN1,07:30:00,07:30:00,S_MID,2,0,0",
        "T_IN1,07:50:00,07:50:00,S_BT,3,1,0",
        "T_WK_OUT,11:00:00,11:00:00,S_BT,1,0,1",
        "T_WK_OUT,11:40:00,11:40:00,S_TERM,2,1,0",
        "T_WK_IN,12:10:00,12:10:00,S_TERM,1,0,1",
        "T_WK_IN,12:50:00,12:50:00,S_BT,2,1,0",
        "T_CIRC1,08:00:00,08:00:00,S_BT,1,0,1",
        "T_CIRC1,08:12:00,08:12:00,S_UNI,2,0,0",
        "T_CIRC1,08:30:00,08:30:00,S_UNI,3,0,0",
        "T_CIRC1,08:45:00,08:45:00,S_BT,4,1,0",
        "T_LIM1,09:10:00,09:10:00,S_IRI,1,0,1",
        "T_LIM1,09:30:00,09:30:00,S_BT,2,1,0",
      ].join("\n"),
    });

    const ds = buildCarFreeDataset({
      feeds: [feed],
      areaCompare,
      generatedAt: "2026-12-10",
    });

    const imai = ds.districts.find((d) => d.id === "imai");
    const shimoimai = imai?.stops.find((s) => s.name === "下今井");
    expect(shimoimai).toBeDefined();
    expect(shimoimai?.weekdayOneWayTrips).toBe(1);
    expect(shimoimai?.weekdayMorningOneWayTrips).toBe(1);
    expect(shimoimai?.weekdayLastReturnStationDepMin).toBe(20 * 60);
    expect(shimoimai?.weekdayLastReturnArrivalMin).toBe(20 * 60 + 40);
    expect(shimoimai?.saturdayOneWayTrips).toBe(1);
    expect(shimoimai?.sundayOneWayTrips).toBe(1);
    expect(shimoimai?.sundayLastReturnArrivalMin).toBe(11 * 60 + 40);
    expect(shimoimai?.sundayLastReturnStationDepMin).toBe(11 * 60);

    const joto = ds.districts.find((d) => d.id === "joto");
    const shindai = joto?.stops.find((s) => s.name === "信州大学前");
    expect(shindai?.weekdayOneWayTrips).toBe(1);
    expect(shindai?.weekdayMorningOneWayTrips).toBe(1);

    const iriyamabe = ds.districts.find((d) => d.id === "iriyamabe");
    const takahara = iriyamabe?.stops.find((s) => s.name === "高原入口");
    expect(takahara?.isWeekdayLimited).toBe(true);
    expect(takahara?.runsEveryWeekday).toBe(false);
    expect(takahara?.weekdayOneWayTrips).toBe(0.4);
  });

  it("validates generated src/data/car-free-check.json against schema and real GTFS counts", async () => {
    const raw = await readFile(
      path.resolve("src/data/car-free-check.json"),
      "utf-8",
    );
    const dataset = carFreeDatasetSchema.parse(JSON.parse(raw));
    expect(dataset.districts).toHaveLength(35);
    expect(dataset.stats.mappedStopCount).toBe(628);
    expect(dataset.stats.routeCount).toBe(34);
    expect(dataset.stats.noSundayStopCount).toBeGreaterThan(300);

    const imai = dataset.districts.find((d) => d.id === "imai");
    const shimoimai = imai?.stops.find((s) => s.name === "下今井");
    expect(shimoimai?.weekdayLastReturnArrivalMin).not.toBeNull();

    const niimura = dataset.districts.find((d) => d.id === "niimura");
    expect(niimura?.stopCount).toBe(0);
    expect(niimura?.stations).toHaveLength(3);
  });
});
