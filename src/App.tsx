import { useEffect, useState } from 'react'
import { supabase } from './supabase'

function App() {
  const [status, setStatus] = useState('Chine-check ang koneksyon...')

  useEffect(() => {
    supabase.auth.getSession().then(({ error }) => {
      setStatus(error ? `May error: ${error.message}` : 'Nakakonekhta sa Supabase!')
    })
  }, [])

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold text-blue-600">Konekta</h1>
      <p className="mt-2">{status}</p>
    </div>
  )
}

export default App