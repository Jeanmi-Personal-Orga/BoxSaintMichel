'use client'

import { useEffect, useState } from 'react'

interface Star {
  id: number; x: number; y: number; size: number; delay: number; duration: number
}

export default function StarField() {
  const [stars, setStars] = useState<Star[]>([])

  useEffect(() => {
    const spawn = () => {
      const star: Star = {
        id: Date.now() + Math.random(),
        x: Math.random() * 100,
        y: Math.random() * 100,
        size: Math.random() * 3 + 1,
        delay: Math.random() * 2,
        duration: Math.random() * 2 + 1,
      }
      setStars((prev) => [...prev.slice(-40), star])
    }

    spawn()
    const interval = setInterval(spawn, 300)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      {stars.map((s) => (
        <div
          key={s.id}
          className="absolute animate-ping rounded-full bg-[#E8DCCB]"
          style={{
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.duration}s`,
            opacity: 0.8,
          }}
        />
      ))}
    </div>
  )
}
