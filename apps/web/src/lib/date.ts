import dayjs from "dayjs";

export function formatDateYMD(value: string) {
  return dayjs(value).format("YYYY-MM-DD");
}
