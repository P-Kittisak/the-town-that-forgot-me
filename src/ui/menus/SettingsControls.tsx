import { useAudioStore } from '../../engine/audio/audioStore'
import { TOUCH_SIZES, useTouchSettings } from '../../engine/ui/touchSettings'
import { useIsTouchDevice } from '../../hooks/useIsTouchDevice'
import { useT } from '../../hooks/useT'
import { changeAudio, changeTouchSize } from '../../services/settings'
import { buttonClass } from '../common/styles'
import { LanguageToggle } from './LanguageToggle'

// การตั้งค่าที่ใช้ร่วมกันระหว่างหน้าเมนูหลักและเมนูระหว่างเล่น : เสียง, ภาษา, ขนาดปุ่มสัมผัส
export function SettingsControls() {
  const t = useT()
  const isTouch = useIsTouchDevice()
  const volume = useAudioStore((state) => state.volume)
  const muted = useAudioStore((state) => state.muted)
  const touchSize = useTouchSettings((state) => state.size)

  return (
    <div data-testid="settings" className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">
            {t('ui.menu.volume')}
            <input
              type="range"
              data-testid="volume-slider"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(event) => changeAudio({ volume: Number(event.target.value) / 100 })}
              className="w-32 accent-red-400"
            />
            <span data-testid="volume-value" className="w-8 text-right tabular-nums">
              {Math.round(volume * 100)}
            </span>
          </label>
          <button
            type="button"
            data-testid="mute-toggle"
            aria-pressed={muted}
            onClick={() => changeAudio({ muted: !muted })}
            className={buttonClass}
          >
            {t(muted ? 'ui.menu.unmute' : 'ui.menu.mute')}
          </button>
        </div>
        <LanguageToggle />
      </div>

      {isTouch && (
        <div className="flex flex-wrap items-center gap-2">
          <span>{t('ui.menu.touch_size')}</span>
          {TOUCH_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              data-testid={`touch-size-${size}`}
              aria-pressed={size === touchSize}
              onClick={() => changeTouchSize(size)}
              className={`${buttonClass} ${size === touchSize ? 'border-red-400 bg-red-950/70' : ''}`}
            >
              {t(`ui.menu.size.${size}`)}
            </button>
          ))}
        </div>
      )}

      <p data-testid="controls-help" className="text-xs whitespace-pre-wrap text-neutral-400">
        {t(isTouch ? 'ui.menu.help_touch' : 'ui.hint.controls')}
      </p>
    </div>
  )
}
