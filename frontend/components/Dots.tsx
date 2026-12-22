export default function Dots() {
  return (
    <div className="flex gap-3 justify-center" role="status" aria-label="Loading">
      <div className="w-3 h-3 rounded-full bg-blue-400 dot-1" />
      <div className="w-3 h-3 rounded-full bg-purple-400 dot-2" />
      <div className="w-3 h-3 rounded-full bg-pink-400 dot-3" />
    </div>
  )
}
