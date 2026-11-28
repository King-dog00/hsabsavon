let counter = 0;

/** Sortable, collision resistant id: time + counter + randomness. */
export function newId(): string {
  counter = (counter + 1) % 1679616;
  const time = Date.now().toString(36).padStart(9, '0');
  const seq = counter.toString(36).padStart(4, '0');
  let rand = '';
  for (let i = 0; i < 10; i++) rand += Math.floor(Math.random() * 36).toString(36);
  return `${time}${seq}${rand}`;
}
