export const ACTIVITY_KINDS = ['Sight', 'Food', 'Transport', 'Stay', 'Flight'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export interface ActivityView {
  id: string;
  name: string;
  /** HH:MM */
  time: string;
  kind: ActivityKind;
}

export interface NewActivity {
  name: string;
  /** ISO date YYYY-MM-DD inside the trip's range */
  day: string;
  /** HH:MM */
  time: string;
  kind: ActivityKind;
}

export interface TripRow {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

export type DatedActivity = ActivityView & { day: string };

export interface DayView {
  label: string;
  date: string;
  activities: ActivityView[];
}

export interface TripView extends TripRow {
  days: DayView[];
}
