/** Короткий взмах допустим только при уверенной горизонтальной скорости. */
export function swipeDirection(x: number, y: number, velocityX: number) {
  const distance = Math.abs(x);
  if (distance < 20 || distance < Math.abs(y) * 1.3) return null;
  if (distance < 56 && Math.sign(x) * velocityX < 550) return null;
  return x < 0 ? 'next' : 'previous';
}
