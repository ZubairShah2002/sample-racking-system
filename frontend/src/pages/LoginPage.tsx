import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react'
import { login } from '@/features/auth/api'
import { useAuthStore } from '@/stores/auth-store'
import { toast } from '@/components/feedback/Toast'
import { cn } from '@/lib/cn'
import styles from './LoginPage.module.css'

const QUALITY = 'QUALITY'.split('')
const CONTROL = 'CONTROL'.split('')
// Deterministic barcode widths (2 / 4 / 6 px) so it reads like a real scan.
const BARS = Array.from({ length: 42 }, (_, i) => [2, 4, 2, 6, 2, 2, 4, 2, 4, 6, 2, 2][i % 12])
const STRIPES = Array.from({ length: 8 })

/** Quick "decode" scramble for a single line of mono text. */
function Scramble({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  const [out, setOut] = useState('')
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOut(text)
      return
    }
    const glyphs = '#%&/\\<>*0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const total = 16
    let frame = 0
    let interval: ReturnType<typeof setInterval>
    const start = setTimeout(() => {
      interval = setInterval(() => {
        frame++
        const revealed = Math.floor((frame / total) * text.length)
        let s = ''
        for (let i = 0; i < text.length; i++) {
          const c = text[i]
          s += i < revealed || c === ' ' || c === '/' ? c : glyphs[Math.floor(Math.random() * glyphs.length)]
        }
        setOut(s)
        if (frame >= total) {
          clearInterval(interval)
          setOut(text)
        }
      }, 26)
    }, delay)
    return () => {
      clearTimeout(start)
      clearInterval(interval)
    }
  }, [text, delay])
  return <span className={className}>{out}</span>
}

export default function LoginPage() {
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [remember, setRemember] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exiting, setExiting] = useState(false)

  const cardRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLHeadingElement>(null)
  const botRef = useRef<HTMLHeadingElement>(null)

  // Subtle mouse parallax on the two words (desktop, non-reduced-motion only).
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const coarse = window.matchMedia('(pointer: coarse)').matches
    if (reduce || coarse) return
    let enabled = false
    const enable = setTimeout(() => (enabled = true), 3000)
    const onMove = (e: MouseEvent) => {
      if (!enabled) return
      const dx = (e.clientX / window.innerWidth - 0.5) * 8
      topRef.current?.style.setProperty('--px', `${dx}px`)
      botRef.current?.style.setProperty('--px', `${-dx}px`)
    }
    window.addEventListener('mousemove', onMove)
    return () => {
      clearTimeout(enable)
      window.removeEventListener('mousemove', onMove)
    }
  }, [])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const result = await login(username.trim(), password)
      setAuth(
        {
          id: result.user.id,
          username: result.user.username,
          email: result.user.email,
          fullName: result.user.fullName,
          roles: result.user.roles,
        },
        result.token,
      )
      toast({ type: 'success', title: `Welcome back, ${result.user.fullName}` })
      setExiting(true)
      window.setTimeout(() => navigate('/sample-tracking/dashboard', { replace: true }), 650)
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Unable to sign in. Please check your credentials.'
      setError(message)
      setSubmitting(false)
      // tight horizontal shake via Web Animations API (no CSS re-trigger issues)
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        cardRef.current?.animate(
          [
            { transform: 'translateX(0)' },
            { transform: 'translateX(-8px)' },
            { transform: 'translateX(8px)' },
            { transform: 'translateX(-6px)' },
            { transform: 'translateX(6px)' },
            { transform: 'translateX(0)' },
          ],
          { duration: 400, easing: 'ease-in-out' },
        )
      }
    }
  }

  return (
    <div className={cn(styles.page, exiting && styles.exiting)}>
      <span className={styles.grain} aria-hidden />

      {/* top band */}
      <div className={styles.topBand}>
        <div className={styles.tagline}>
          <Scramble text="INSPECT / ANALYSE / IMPROVE" delay={1000} />
          <span className={styles.hline} aria-hidden />
        </div>
        <svg className={styles.checkCircle} viewBox="0 0 48 48" aria-hidden>
          <circle cx="24" cy="24" r="22" />
          <path d="M15 24.5l6 6 12-13" />
        </svg>
      </div>

      {/* stage */}
      <div className={styles.stage}>
        <div className={styles.stripes} aria-hidden>
          {STRIPES.map((_, i) => (
            <span key={i} className={styles.stripe} style={{ animationDelay: `${0.4 + i * 0.06}s` }} />
          ))}
        </div>

        <h1 className={cn(styles.word, styles.wordTop)} aria-label="QUALITY" ref={topRef}>
          {QUALITY.map((ch, i) => (
            <span
              key={i}
              aria-hidden
              className={cn(styles.letter, styles.fromRight)}
              style={{ animationDelay: `${0.1 + i * 0.07}s` }}
            >
              {ch}
            </span>
          ))}
        </h1>

        {/* login card */}
        <div className={styles.card} ref={cardRef}>
          <div className={cn(styles.brand, styles.cardReveal)} style={{ animationDelay: '1.95s' }}>
            <span className={styles.logoPhoto}>
              <img src="/images/qc-logo.jpg" alt="QC Portal logo" width={41} height={92} />
            </span>
            <span className={styles.brandDivider} aria-hidden />
            <span className={styles.brandText}>
              <strong>QC PORTAL</strong>
              <span>SECURE ACCESS</span>
            </span>
          </div>

          <form className={styles.formSide} onSubmit={onSubmit}>
            <div className={styles.fieldRow}>
              <div className={cn(styles.field, styles.cardReveal)} style={{ animationDelay: '2.05s' }}>
                <label htmlFor="login-username">
                  <User size={13} /> Employee ID
                </label>
                <div className={styles.inputWrap}>
                  <input
                    id="login-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    autoFocus
                    required
                  />
                </div>
              </div>

              <div className={cn(styles.field, styles.cardReveal)} style={{ animationDelay: '2.15s' }}>
                <label htmlFor="login-password">
                  <Lock size={13} /> Password
                </label>
                <div className={styles.inputWrap}>
                  <input
                    id="login-password"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className={styles.pwToggle}
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className={cn(styles.signIn, styles.cardReveal)}
                style={{ animationDelay: '2.25s' }}
                disabled={submitting}
              >
                {submitting ? (
                  <span className={styles.loadingLine} />
                ) : (
                  <>
                    SIGN IN <ArrowRight size={15} className={styles.arrow} />
                  </>
                )}
              </button>
            </div>

            <div className={cn(styles.cardFoot, styles.cardReveal)} style={{ animationDelay: '2.35s' }}>
              <label className={styles.remember}>
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                <span className={styles.checkbox} aria-hidden />
                Remember me
              </label>
              <button type="button" className={styles.forgot}>
                Forgot password?
              </button>
              <span className={styles.footDivider} aria-hidden />
              <span className={styles.secure}>
                <Lock size={12} /> Encrypted connection
              </span>
            </div>

            {error && (
              <div className={styles.errorMsg} role="alert">
                / {error}
              </div>
            )}
          </form>
        </div>

        <h1 className={cn(styles.word, styles.wordBottom)} aria-label="CONTROL" ref={botRef}>
          {CONTROL.map((ch, i) => (
            <span
              key={i}
              aria-hidden
              className={cn(styles.letter, styles.fromLeft)}
              style={{ animationDelay: `${0.1 + (CONTROL.length - 1 - i) * 0.07}s` }}
            >
              {ch}
            </span>
          ))}
        </h1>

        <div className={styles.sideRight}>
          <span className={styles.vline} aria-hidden />
          <p>
            HIGH STANDARDS.
            <br />
            BETTER QUALITY.
            <br />
            A STRONGER TOMORROW.
          </p>
        </div>
      </div>

      {/* bottom band */}
      <div className={styles.bottomBand}>
        <div className={styles.deptBlock}>
          <span className={styles.vline} aria-hidden />
          <p>
            QUALITY CONTROL DEPARTMENT /<br />
            PRODUCT QUALITY ASSURANCE /<br />
            EST. 2024
          </p>
        </div>
        <div className={styles.barcode} aria-hidden>
          {BARS.map((w, i) => (
            <span
              key={i}
              className={styles.bar}
              style={{ width: `${w}px`, animationDelay: `${1.3 + i * 0.012}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
