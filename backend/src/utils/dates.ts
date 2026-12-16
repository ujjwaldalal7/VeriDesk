export const parseDateOnly = (value: string) =>
  new Date(`${value}T00:00:00.000Z`);

export const toDateOnly = (date: Date) => date.toISOString().slice(0, 10);

export const addDays = (date: Date, days: number) => {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
};

export const isWeekend = (date: Date) => {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
};

export const startOfMonthUtc = (year: number, month1: number) =>
  new Date(Date.UTC(year, month1 - 1, 1));

export const endOfMonthUtc = (year: number, month1: number) =>
  new Date(Date.UTC(year, month1, 0));
