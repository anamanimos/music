const getStorageKey = () => {
  const account =
    localStorage.getItem('userId') || localStorage.getItem('username') || ''
  const clean = account.trim().toLowerCase()
  return clean ? `state_${clean}` : 'state'
}

export const loadState = () => {
  try {
    const serializedState = localStorage.getItem(getStorageKey())
    if (serializedState === null) {
      return undefined
    }
    return JSON.parse(serializedState)
  } catch (err) {
    return undefined
  }
}

export const saveState = (state) => {
  try {
    const serializedState = JSON.stringify(state)
    localStorage.setItem(getStorageKey(), serializedState)
  } catch (err) {
    // Ignore write errors
  }
}
