export function validLogin(s: unknown) {
  return (
    typeof s === "string" &&
    !/[\s\p{Cc}\p{Cf}]/u.test(s) &&
    Array.from(s).length >= 1 &&
    Array.from(s).length <= 20
  );
}
export function validPassword(s: unknown) {
  return (
    typeof s === "string" &&
    Array.from(s).length >= 6 &&
    Array.from(s).length <= 30
  );
}
