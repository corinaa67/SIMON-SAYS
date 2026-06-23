import { useState, useRef, useCallback } from 'react'
import './App.css'

type ColorType = 'red' | 'blue' | 'green' | 'yellow'
type GameStatus = 'idle' | 'playingSequence' | 'awaitingPlayer' | 'gameOver' | 'won'

interface Color {
  id: ColorType
  hex: string
  label: string
}

const COLORS: Record<ColorType, Color> = {
  red: { id: 'red', hex: '#711DB0', label: 'Color 1' },
  blue: { id: 'blue', hex: '#C21292', label: 'Color 2' },
  green: { id: 'green', hex: '#EF4040', label: 'Color 3' },
  yellow: { id: 'yellow', hex: '#FFA732', label: 'Color 4' },
}

const COLOR_IDS: ColorType[] = ['red', 'blue', 'green', 'yellow']
const TOTAL_ROUNDS = 4

// Utility function to generate random color
const generateRandomColor = (): ColorType => {
  return COLOR_IDS[Math.floor(Math.random() * COLOR_IDS.length)]
}

// Utility function to play beep sound
const playBeep = (frequency: number, duration: number = 150) => {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(audioContext.destination)

    oscillator.frequency.value = frequency
    oscillator.type = 'sine'

    gainNode.gain.setValueAtTime(0.8, audioContext.currentTime)
    gainNode.gain.exponentialRampToValueAtTime(0.02, audioContext.currentTime + duration / 1000)

    oscillator.start(audioContext.currentTime)
    oscillator.stop(audioContext.currentTime + duration / 1000)
  } catch (e) {
    console.log('Audio not supported')
  }
}

const getFrequency = (color: ColorType): number => {
  const frequencies: Record<ColorType, number> = {
    red: 261.63,
    blue: 329.63,
    green: 392.0,
    yellow: 523.25,
  }
  return frequencies[color]
}

function App() {
  const [sequence, setSequence] = useState<ColorType[]>([])
  const [playerSequence, setPlayerSequence] = useState<ColorType[]>([])
  const [score, setScore] = useState(0)
  const [gameStatus, setGameStatus] = useState<GameStatus>('idle')
  const [flashingColor, setFlashingColor] = useState<ColorType | null>(null)
  const [round, setRound] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [showRules, setShowRules] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium')
  const [soundProfile, setSoundProfile] = useState<'default' | 'alt' | 'off'>('default')
  const gameSpeedRef = useRef(1)
  const isPlayingRef = useRef(false)

  // helper to play sound according to profile
  const playSoundForColor = useCallback((color: ColorType, duration: number = 150) => {
    if (soundProfile === 'off') return
    if (soundProfile === 'alt') {
      // alternate frequencies
      const altFreq: Record<ColorType, number> = { red: 300, blue: 380, green: 450, yellow: 600 }
      playBeep(altFreq[color], duration)
      return
    }
    // default
    playBeep(getFrequency(color), duration)
  }, [soundProfile])

  // Flash a single color
  const flashColor = useCallback((color: ColorType, duration: number = 500): Promise<void> => {
    return new Promise((resolve) => {
      setFlashingColor(color)
      playSoundForColor(color, duration)
      setTimeout(() => {
        setFlashingColor(null)
        resolve()
      }, duration)
    })
  }, [playSoundForColor])

  // Play the sequence
  const playSequence = useCallback(
    async (colors: ColorType[]) => {
      isPlayingRef.current = true
      setGameStatus('playingSequence')

      for (let i = 0; i < colors.length; i++) {
        await new Promise((resolve) => setTimeout(resolve, 500))
        await flashColor(colors[i], 500)
      }

      setGameStatus('awaitingPlayer')
      isPlayingRef.current = false
    },
    [flashColor, round]
  )

  // Difficulty params
  const getParamsForDifficulty = (lvl: 'easy' | 'medium' | 'hard') => {
    if (lvl === 'easy') return { start: 1, add: 1 }
    if (lvl === 'medium') return { start: 2, add: 2 }
    return { start: 3, add: 3 }
  }

  // Handle START button click
  const handleStartGame = useCallback(() => {
    const params = getParamsForDifficulty(difficulty)
    const initialSequence: ColorType[] = []
    for (let i = 0; i < params.start; i++) initialSequence.push(generateRandomColor())
    setSequence(initialSequence)
    setPlayerSequence([])
    setScore(0)
    setRound(1)
    gameSpeedRef.current = 1
    setGameStatus('playingSequence')
    setShowSettings(false)
    setShowRules(false)
    playSequence(initialSequence)
  }, [playSequence, difficulty])

  // Handle color button click
  const handleButtonClick = useCallback(
    (clickedColor: ColorType) => {
      if (gameStatus !== 'awaitingPlayer' || isPlayingRef.current || isPaused) return

      // Play sound for button click
      playSoundForColor(clickedColor, 150)

      // Flash the button on click
      setFlashingColor(clickedColor)
      setTimeout(() => setFlashingColor(null), 150)

      const newPlayerSequence = [...playerSequence, clickedColor]
      setPlayerSequence(newPlayerSequence)

      // Check if the clicked color matches the expected color
      if (newPlayerSequence[newPlayerSequence.length - 1] !== sequence[newPlayerSequence.length - 1]) {
        // Wrong color - Game Over
        setGameStatus('gameOver')
        return
      }

      // Check if player completed the sequence
      if (newPlayerSequence.length === sequence.length) {
        // Sequence completed successfully
        setTimeout(() => {
          const newScore = score + 1
          const nextRound = round + 1
          setScore(newScore)

          if (nextRound > TOTAL_ROUNDS) {
            setRound(nextRound)
            setGameStatus('won')
            return
          }

          setRound(nextRound)

          // Add N new colors to sequence for next round based on difficulty
          const params = getParamsForDifficulty(difficulty)
          const additions: ColorType[] = []
          for (let i = 0; i < params.add; i++) additions.push(generateRandomColor())
          const newSequence = [...sequence, ...additions]
          setSequence(newSequence)
          setPlayerSequence([])

          // Play next sequence after delay
          setTimeout(() => {
            playSequence(newSequence)
          }, 1000)
        }, 800)
      }
    },
    [gameStatus, playerSequence, sequence, score, round, playSequence, isPaused]
  )

  // Handle pause/resume
  const handleTogglePause = useCallback(() => {
    if (gameStatus !== 'idle' && gameStatus !== 'gameOver') {
      setIsPaused(!isPaused)
    }
  }, [gameStatus, isPaused])

  // Handle restart
  const handleRestart = useCallback(() => {
    setSequence([])
    setPlayerSequence([])
    setScore(0)
    setGameStatus('idle')
    setFlashingColor(null)
    setRound(0)
    setIsPaused(false)
  }, [])

  return (
    <div className="game-container">
      {/* Score Display (only after start) */}
      {gameStatus !== 'idle' && (
        <div className="score-display">
          <div className="score">Score: {score}</div>
          <div className="round">Round: {round} — {sequence.length} squares</div>
        </div>
      )}

      {/* Control Buttons (pause, bulb=rules, settings) */}
      {gameStatus !== 'idle' && gameStatus !== 'gameOver' && gameStatus !== 'won' && (
        <div className="control-buttons">
          <button className={`pause-button ${isPaused ? 'paused' : ''}`} onClick={handleTogglePause} aria-label="Pause">
            {isPaused ? '▶' : '⏸'}
          </button>
          <button className="icon-button" onClick={() => setShowRules(true)} aria-label="Rules">💡</button>
          <button className="icon-button" onClick={() => setShowSettings(true)} aria-label="Settings">⚙️</button>
        </div>
      )}

      {/* Overlay for Paused state */}
      {isPaused && (
        <div className="pause-overlay">
          <div className="pause-message">
            <h2>PAUSED</h2>
            <p>Click the button again to continue</p>
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {showRules && (
        <div className="rules-overlay" onClick={() => setShowRules(false)}>
          <div className="rules-content" onClick={(e) => e.stopPropagation()}>
            <h2>Rules</h2>
            <ol>
              <li>Watch the sequence of lit colors.</li>
              <li>Repeat the sequence by pressing the colored buttons.</li>
              <li>If you finish the sequence, the next round adds more presses depending on difficulty.</li>
              <li>Wrong press → Game Over.</li>
            </ol>
            <button onClick={() => setShowRules(false)}>Close</button>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div className="settings-overlay" onClick={() => setShowSettings(false)}>
          <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Settings</h2>
            <div className="settings-row">
              <strong>Difficulty:</strong>
              <div>
                <label><input type="radio" name="diff" checked={difficulty === 'easy'} onChange={() => setDifficulty('easy')} /> Easy</label>
                <label><input type="radio" name="diff" checked={difficulty === 'medium'} onChange={() => setDifficulty('medium')} /> Medium</label>
                <label><input type="radio" name="diff" checked={difficulty === 'hard'} onChange={() => setDifficulty('hard')} /> Hard</label>
              </div>
            </div>
            <div className="settings-row">
              <strong>Sound:</strong>
              <select value={soundProfile} onChange={(e) => setSoundProfile(e.target.value as any)}>
                <option value="default">Default</option>
                <option value="alt">Alternate</option>
                <option value="off">Off</option>
              </select>
            </div>
            <div style={{marginTop:12}}>
              <button onClick={() => setShowSettings(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Game Area */}
      <div className="game-area" style={{ opacity: isPaused ? 0.5 : 1 }}>
        {/* START Page */}
        {gameStatus === 'idle' && (
          <div className="start-page">
            <h1 className="start-title">𝓢𝓘𝓜𝓞𝓝 𝓢𝓐𝓨𝓢</h1>
            <button className="start-button" onClick={handleStartGame}>𝓢𝓣𝓐𝓡𝓣</button>
          </div>
        )}

        {/* Color Grid - visible when playing */}
        {gameStatus !== 'idle' && (
          <div className="color-grid">
            {COLOR_IDS.map((colorId) => (
              <button
                key={colorId}
                className={`color-button ${colorId} ${flashingColor === colorId ? 'flashing' : ''}`}
                onClick={() => handleButtonClick(colorId)}
                disabled={gameStatus !== 'awaitingPlayer' || isPaused}
                aria-label={`${COLORS[colorId].label} button`}
                style={{
                  backgroundColor: COLORS[colorId].hex,
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Game Over Overlay */}
      {gameStatus === 'gameOver' && (
        <div className="overlay">
          <div className="game-over-modal">
            <h2>GAME OVER</h2>
            <img src="/kardashian-kim-kardashian.gif" alt="game over" className="game-over-image" />
            <p className="final-score">Your Score: {score}</p>
            <p className="final-round">Rounds Completed: {round - 1}</p>
            <button className="restart-button" onClick={handleRestart}>
              PLAY AGAIN
            </button>
          </div>
        </div>
      )}

      {/* Win Overlay */}
      {gameStatus === 'won' && (
        <div className="overlay">
          <div className="game-over-modal success-modal">
            <h2>YOU WIN!</h2>
            <img src="/kimkardashian-mhmm.gif" alt="you win" className="game-over-image" />
            <p className="final-score">Your Score: {score}</p>
            <button className="restart-button" onClick={handleRestart}>
              PLAY AGAIN
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
