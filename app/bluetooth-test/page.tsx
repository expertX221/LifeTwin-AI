'use client'

import Link from 'next/link'
import {useEffect, useRef, useState, type CSSProperties} from 'react'
import {Watch} from '../../src/data/sources'
import type {Sample} from '../../src/analytics/bpm'

const styles: Record<string, CSSProperties> = {
  page: {minHeight: '100vh', color: '#edf7f6', background: 'radial-gradient(ellipse at 20% 0%, rgba(24,130,132,.28), transparent 45%), #071516', padding: '36px 20px 64px'},
  wrap: {width: 'min(1040px, 100%)', margin: '0 auto'},
  nav: {display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 42},
  link: {color: '#84d5ce', textDecoration: 'none', fontWeight: 700},
  pill: {border: '1px solid rgba(132,213,206,.35)', borderRadius: 999, padding: '8px 13px', color: '#9de5dc', fontSize: 12, letterSpacing: '.12em', fontWeight: 800},
  eyebrow: {color: '#8bd8d1', fontSize: 12, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase'},
  title: {fontSize: 'clamp(34px, 7vw, 62px)', lineHeight: 1.02, letterSpacing: '-.045em', margin: '14px 0 16px', maxWidth: 800},
  lead: {fontSize: 18, lineHeight: 1.6, color: '#b8cccb', maxWidth: 760, margin: '0 0 28px'},
  panel: {border: '1px solid rgba(189,230,226,.14)', borderRadius: 22, background: 'rgba(13,34,35,.88)', padding: 24, boxShadow: '0 18px 60px rgba(0,0,0,.22)', marginTop: 20},
  panelTitle: {fontSize: 20, margin: '0 0 8px'},
  muted: {color: '#a9bfbe', lineHeight: 1.55},
  row: {display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 18},
  button: {border: 0, borderRadius: 12, padding: '13px 18px', color: '#04201e', background: '#8ce2d7', fontSize: 15, fontWeight: 800, cursor: 'pointer'},
  quietButton: {border: '1px solid rgba(189,230,226,.24)', borderRadius: 12, padding: '12px 16px', color: '#e7f4f2', background: 'rgba(255,255,255,.04)', fontSize: 14, fontWeight: 700, cursor: 'pointer'},
  cards: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginTop: 18},
  metric: {border: '1px solid rgba(189,230,226,.12)', borderRadius: 16, padding: 18, background: 'rgba(255,255,255,.025)', minHeight: 118},
  label: {fontSize: 12, color: '#9fb7b6', textTransform: 'uppercase', letterSpacing: '.1em'},
  value: {fontSize: 27, fontWeight: 800, margin: '12px 0 4px'},
  good: {color: '#8ce2d7'},
  warn: {color: '#ffd394'},
  list: {margin: '10px 0 0', paddingLeft: 20, color: '#b8cccb', lineHeight: 1.8},
  footer: {fontSize: 13, color: '#91a8a7', lineHeight: 1.6, marginTop: 20},
}

const sleepLabel = (sample?: Sample) => {
  if (!sample) return 'Waiting for watch data'
  if (sample.sleepSeconds !== undefined) return Math.round(sample.sleepSeconds / 60) + ' min summary received'
  if (sample.sleepStage !== undefined) return 'Sleep stage update received'
  if (sample.sleepingBpm !== undefined) return sample.sleepingBpm + ' BPM during sleep'
  return 'No sleep record received yet'
}

export default function BluetoothTestPage() {
  const [browserSupported, setBrowserSupported] = useState<boolean | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [connected, setConnected] = useState(false)
  const [deviceName, setDeviceName] = useState('')
  const [status, setStatus] = useState('Ready to test direct Bluetooth')
  const [error, setError] = useState('')
  const [capabilities, setCapabilities] = useState<string[]>([])
  const [readings, setReadings] = useState<Sample[]>([])
  const watchRef = useRef<Watch | null>(null)
  const timerRef = useRef<number>(0)
  const cursorRef = useRef(0)

  useEffect(() => {
    setBrowserSupported('bluetooth' in navigator)
    return () => {
      window.clearInterval(timerRef.current)
      void watchRef.current?.disconnect()
    }
  }, [])

  async function connect() {
    if (!browserSupported) {
      setError('Open this page in Chrome or Edge on a computer with Bluetooth.')
      return
    }
    setConnecting(true)
    setError('')
    setCapabilities([])
    setReadings([])
    setDeviceName('')
    setStatus('Choose the watch in the browser Bluetooth window')
    cursorRef.current = 0
    const watch = new Watch()
    watchRef.current = watch
    try {
      await watch.connect()
      setDeviceName(watch.device?.name || 'Bluetooth device')
      setCapabilities([...watch.capabilities])
      setConnected(true)
      setStatus('Connected. Waiting for the watch to send a measurement.')
      timerRef.current = window.setInterval(() => {
        const batch = watch.pull(cursorRef.current)
        if (!batch.length) return
        cursorRef.current = batch[batch.length - 1].t
        setReadings(current => [...current, ...batch].slice(-40))
        setStatus('Receiving live data from the watch')
      }, 250)
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason)
      watchRef.current = null
      await watch.disconnect().catch(() => {})
      if (/does not expose a standard/i.test(message)) {
        setStatus('Bluetooth connected, but no supported health service was found')
        setError('This watch is not exposing heart rate, oxygen or sleep through the standard Bluetooth services this website can read. It is a watch-protocol limitation, not a LifeTwin login or permission problem.')
      } else if (/cancel|abort/i.test(message)) {
        setStatus('Scan cancelled')
        setError('Click Connect to try again and select the watch in Chrome.')
      } else {
        setStatus('Could not connect')
        setError(message)
      }
    } finally {
      setConnecting(false)
    }
  }

  function disconnect() {
    window.clearInterval(timerRef.current)
    timerRef.current = 0
    const watch = watchRef.current
    watchRef.current = null
    void watch?.disconnect()
    setConnected(false)
    setCapabilities([])
    setStatus('Disconnected')
    setError('')
  }

  const latestHeart = [...readings].reverse().find(sample => sample.bpm !== undefined)
  const latestOxygen = [...readings].reverse().find(sample => sample.oxygen !== undefined)
  const latestSleep = [...readings].reverse().find(sample => sample.sleepSeconds !== undefined || sample.sleepStage !== undefined || sample.sleepingBpm !== undefined)
  const stamp = (sample?: Sample) => sample ? new Date(sample.t).toLocaleTimeString() : '—'

  return (
    <main style={styles.page}>
      <div style={styles.wrap}>
        <nav style={styles.nav}>
          <Link href="/dashboard" style={styles.link}>← LifeTwin dashboard</Link>
          <span style={styles.pill}>DIRECT BLUETOOTH TEST</span>
        </nav>

        <header>
          <div style={styles.eyebrow}>Fastrack Jupiter S1 · 38136PP03K</div>
          <h1 style={styles.title}>Test the watch directly from this website.</h1>
          <p style={styles.lead}>No extra Android app. LifeTwin asks Chrome or Edge to connect to the watch over Bluetooth LE and checks which standard health services it actually exposes.</p>
        </header>

        <section style={styles.panel}>
          <h2 style={styles.panelTitle}>Connect your watch</h2>
          <p style={styles.muted}>Use this page on your laptop in Chrome or Edge. Turn on laptop Bluetooth, wake the watch, and temporarily turn off Bluetooth on your Moto G45 so Fastrack Smart World releases the watch. Do not remove or forget the watch from your phone.</p>
          <div style={styles.row}>
            <button type="button" style={{...styles.button, opacity: connecting || connected || browserSupported === false ? .55 : 1}} disabled={connecting || connected || browserSupported === false} onClick={() => { void connect() }}>
              {connecting ? 'Checking watch…' : connected ? 'Watch connected' : 'Scan for Bluetooth watch'}
            </button>
            {connected ? <button type="button" style={styles.quietButton} onClick={disconnect}>Disconnect</button> : null}
            <span style={styles.muted}>{status}</span>
          </div>
          {browserSupported === false ? <p role="alert" style={styles.warn}>Web Bluetooth is unavailable here. Open this HTTPS page in desktop Chrome or Edge.</p> : null}
          {deviceName ? <p style={styles.muted}>Selected device: <strong>{deviceName}</strong></p> : null}
          {error ? <p role="alert" style={styles.warn}>{error}</p> : null}
        </section>

        <section style={styles.panel} aria-label="Bluetooth capability results">
          <h2 style={styles.panelTitle}>What the watch exposes</h2>
          <p style={styles.muted}>The browser checks standard heart-rate, pulse-oximeter and sleep services. It only displays measurements the watch actually sends.</p>
          <div style={styles.cards}>
            <article style={styles.metric}>
              <div style={styles.label}>Heart rate</div>
              <div style={styles.value}>{latestHeart?.bpm !== undefined ? latestHeart.bpm + ' BPM' : '—'}</div>
              <div style={styles.muted}>{latestHeart ? 'Received ' + stamp(latestHeart) : capabilities.includes('Heart rate') ? 'Service found; waiting for a reading' : connected ? 'Not exposed by this connection' : 'Not checked yet'}</div>
            </article>
            <article style={styles.metric}>
              <div style={styles.label}>Oxygen saturation</div>
              <div style={styles.value}>{latestOxygen?.oxygen !== undefined ? latestOxygen.oxygen + '%' : '—'}</div>
              <div style={styles.muted}>{latestOxygen ? 'Received ' + stamp(latestOxygen) : capabilities.includes('SpO₂') ? 'Service found; waiting for a reading' : connected ? 'Not exposed by this connection' : 'Not checked yet'}</div>
            </article>
            <article style={styles.metric}>
              <div style={styles.label}>Sleep</div>
              <div style={styles.value}>{capabilities.some(item => item.startsWith('Sleep')) ? 'Service found' : '—'}</div>
              <div style={styles.muted}>{sleepLabel(latestSleep)}</div>
            </article>
          </div>
          {capabilities.length ? <p style={styles.muted}>Detected: <strong>{capabilities.join(' · ')}</strong></p> : connected ? <p style={styles.warn}>Bluetooth connected, but no standard health service was detected.</p> : null}
        </section>

        <section style={styles.panel}>
          <h2 style={styles.panelTitle}>What this test can confirm</h2>
          <ul style={styles.list}>
            <li>A browser can pair directly with the watch without a phone companion app.</li>
            <li>Heart rate, SpO₂ and sleep appear only if the watch exposes compatible Bluetooth services.</li>
            <li>If the picker lists generic device names, select only the watch you recognize; otherwise cancel and try again after turning phone Bluetooth off.</li>
          </ul>
          <p style={styles.footer}>Fastrack’s product listing confirms Bluetooth connectivity, but does not publish which health data services this model exposes. This page tests that on the actual watch. Readings stay in this browser tab and are not uploaded by this test page. The page requires HTTPS and a button press before Chrome can request Bluetooth access.</p>
          <div style={styles.row}>
            <a style={styles.link} href="https://www.fastrack.in/product/fastrack-volt-s1-smart-watch-with-teal-silicone-strap-for-unisex-38136pp03k.html?lang=en_IN&plp=true" target="_blank" rel="noreferrer">Fastrack model listing ↗</a>
            <a style={styles.link} href="https://developer.chrome.com/docs/capabilities/bluetooth?hl=en" target="_blank" rel="noreferrer">Chrome Web Bluetooth requirements ↗</a>
          </div>
        </section>
      </div>
    </main>
  )
}
