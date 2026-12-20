import {
  format,
  subDays,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
} from "date-fns";
export const toDateKey = (date) => format(date, "yyyy-MM-dd");

export const todayKey = () => toDateKey(new Date());

// lets define 90 day function ti get the last 90 days from today
export const last90Days = () => {
  const endDate = new Date();
  const startDate = subDays(endDate, 89);
  return eachDayOfInterval({ start: startDate, end: endDate });
};

// current week function to get the current week from today
export const currentWeek = () => {
  const now = new Date();
  const startDate = startOfWeek(now, { weekStartsOn: 1 });
  const end = endOfWeek(now, { weekStartsOn: 1 });
  return eachDayOfInterval({ start: startDate, end: end });
};

//last n day function to get the last n days from today
export const lastNDays = (n) => {
  const endDate = new Date();
  const startDate = subDays(endDate, n - 1);
  return eachDayOfInterval({ start: startDate, end: endDate });
};

// and finally add a calcstreek
export const calcStreak = (sortedDateKeys) => {
  //sortedDateKeys newest first, unique
  if (!sortedDateKeys.length) return { currentStreak: 0, longestStreak: 0 };
  const set = new Set(sortedDateKeys);
  const today = todayKey();
  const yesterday = toDateKey(subDays(new Date(), 1));

  let current = 0;
  let cursor = new Date();
  if (!set.has(today) && !set.has(yesterday)) {
    current = 0;
  } else {
    if (!set.has(today)) cursor = subDays(cursor, 1);
    while (set.has(toDateKey(cursor))) {
      current++;
      cursor = subDays(cursor, 1);
    }
  }

  const sortedAsc = [...sortedDateKeys].sort();
  let longest = 0;
  let run = 0;
  let prev = null;
  for (const k of sortedAsc) {
    if (prev) {
      const d = new Date(k);
      const p = new Date(prev);
      const diff = Math.round(d - p) / (1000 * 60 * 60 * 24);
      if (diff === 1) run += 1;
      else run = 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prev = k;
  }
  return { current, longest };
};
