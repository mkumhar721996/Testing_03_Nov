/** Play-money amount for display: up to 2 decimals, trailing zeros dropped (a win can hold cents). */
export function formatCredits(amount: number): string {
  return `${Number(amount.toFixed(2))} credits`
}
