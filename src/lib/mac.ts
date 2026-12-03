const compactMacPattern = /^[0-9A-F]{12}$/
const colonMacPattern = /^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/
const hyphenMacPattern = /^(?:[0-9A-F]{2}-){5}[0-9A-F]{2}$/

export function normalizeMacAddress(value: string): string | null {
  const mac = value.trim().toUpperCase()
  if (!compactMacPattern.test(mac) && !colonMacPattern.test(mac) && !hyphenMacPattern.test(mac)) {
    return null
  }

  return mac.replace(/[:-]/g, '').match(/.{2}/g)?.join(':') ?? null
}
