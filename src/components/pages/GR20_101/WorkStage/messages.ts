import { defineMessages } from '../../../../utils/i18n'

export const MESSAGES = defineMessages({
  ja: {
    openLabel: (title: string) => `${title} を新しいタブで開く`,
    open: '作品を開く',
    note: '新しいタブで全画面表示します。WebGL2 に対応したブラウザが必要です。',
    source: 'ソースを見る',
    download: '一式をダウンロード（zip）',
  },
  en: {
    openLabel: (title: string) => `Open ${title} in a new tab`,
    open: 'Open the work',
    note: 'Opens full screen in a new tab. A browser with WebGL2 is required.',
    source: 'View source',
    download: 'Download all (zip)',
  },
})
