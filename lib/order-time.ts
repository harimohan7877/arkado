// Postgres timestamp without time zone comes from a UTC ISO write.
export function orderInstant(value: string) {
  return /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?$/.test(value)
    ? value.replace(" ", "T") + "Z" : value;
}
