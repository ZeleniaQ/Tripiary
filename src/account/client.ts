import type { Visit } from "../journal/journal";
export type User = {
  id: string;
  name: string;
  login: string;
  revision: number;
  rows: Visit[];
};
export async function api<T>(method: string, body: object = {}): Promise<T> {
  const response = await fetch("./api/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}
