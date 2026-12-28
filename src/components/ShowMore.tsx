/** Long lists are drawn a page at a time, because thousands of rows at once would freeze a phone. */
export function ShowMore({ left, onClick }: { left: number; onClick: () => void }) {
  return <button className="btn show-more" onClick={onClick}>Show more · {left.toLocaleString()} left</button>
}
