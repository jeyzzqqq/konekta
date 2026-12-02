type ToastProps = {
  message: string
  variant: 'success' | 'error'
}

export default function Toast({ message, variant }: ToastProps) {
  const isError = variant === 'error'

  return (
    <div
      aria-live={isError ? 'assertive' : 'polite'}
      className={`rounded-lg border px-3 py-2.5 text-sm ${
        isError
          ? 'border-danger/20 bg-danger-bg text-danger'
          : 'border-success/20 bg-success-bg text-success'
      }`}
      role={isError ? 'alert' : 'status'}
    >
      {message}
    </div>
  )
}
