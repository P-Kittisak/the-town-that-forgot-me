import { LANGUAGES, useLocalizationStore } from '../../engine/localization/localizationStore'
import { useT } from '../../hooks/useT'
import { changeLanguage } from '../../services/settings'

export function LanguageToggle() {
  const t = useT()
  const language = useLocalizationStore((state) => state.language)
  const next = LANGUAGES[(LANGUAGES.indexOf(language) + 1) % LANGUAGES.length]

  return (
    <button
      type="button"
      data-testid="language-toggle"
      aria-label={t('ui.language.switch')}
      onClick={() => changeLanguage(next)}
      className="pointer-events-auto rounded border border-white/30 bg-black/60 px-3 py-1 text-xs font-bold text-white uppercase"
    >
      {t('ui.language.label')} : {language}
    </button>
  )
}
