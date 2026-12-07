import { D } from "./project-first.mjs";

/** @param {{title: string, originalName: string}} journal */
export function journalTitle({ title, originalName }) {
  const number = originalName.match(/(?:^|[_-])cr[-_ ]?(\d{3})/i)?.[1];
  const id = number ? "CR-" + number : "";
  const change = D.road.find(change => change.id === id);
  const topic = change?.title ?? title;
  return { id, topic, title: id && change ? id + " — " + topic : title, change };
}
