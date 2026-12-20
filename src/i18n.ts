/**
 * Lightweight in-memory localization driven exclusively by ytgame.system.getLanguage().
 * Never reads navigator.language and never stores language in cloud save.
 */

export interface UiStrings {
  loading: string;
  play: string;
  customize: string;
  customizeSlimes: string;
  leaderboards: string;
  coopBoards: string;
  modeSolo: string;
  modeCoop: string;
  taglineSolo: string;
  taglineCoop: string;
  paused: string;
  resume: string;
  restartRun: string;
  mainMenu: string;
  splattered: string;
  score: string;
  level: string;
  best: string;
  topRuns: string;
  playAgain: string;
  keepRunning: string;
  nextStage: string;
  reviveAd: string;
  doubleScoreAd: string;
  adLoading: string;
  adUnavailable: string;
  reviveCallout: string;
  doubleScoreCallout: string;
  newRecord: string;
}

const EN_STRINGS: UiStrings = {
  loading: 'LOADING PRISM ARENA...',
  play: 'PLAY',
  customize: '✦ CUSTOMIZE',
  customizeSlimes: '✦ CUSTOMIZE SLIMES',
  leaderboards: '🏆 LEADERBOARDS',
  coopBoards: '🏆 CO-OP BOARDS',
  modeSolo: 'SOLO (MIRRORED)',
  modeCoop: '2P CO-OP',
  taglineSolo: 'Mirrored Dual-Lane Jelly Runner',
  taglineCoop: '2-Player Split-Control Co-op Stages',
  paused: 'PAUSED',
  resume: 'RESUME',
  restartRun: 'RESTART RUN',
  mainMenu: 'MAIN MENU',
  splattered: 'SPLATTERED!',
  score: 'Score',
  level: 'Level',
  best: 'Best',
  topRuns: 'Top Prism Runs',
  playAgain: 'PLAY AGAIN',
  keepRunning: 'KEEP RUNNING',
  nextStage: 'NEXT STAGE ▶',
  reviveAd: '▶ REVIVE + SHIELD',
  doubleScoreAd: '▶ 2X SCORE',
  adLoading: 'LOADING AD...',
  adUnavailable: 'AD UNAVAILABLE RIGHT NOW',
  reviveCallout: 'SECOND WIND! PRISM SHIELD!',
  doubleScoreCallout: '2X SCORE BONUS APPLIED!',
  newRecord: '★ NEW RECORD ★',
};

const LOCALE_OVERRIDES: Record<string, Partial<UiStrings>> = {
  es: {
    loading: 'CARGANDO ARENA...',
    play: 'JUGAR',
    customize: '✦ PERSONALIZAR',
    customizeSlimes: '✦ PERSONALIZAR SLIMES',
    leaderboards: '🏆 CLASIFICACIÓN',
    coopBoards: '🏆 TABLA CO-OP',
    modeSolo: 'SOLO (ESPEJO)',
    modeCoop: 'CO-OP 2J',
    taglineSolo: 'Corredor Doble en Espejo',
    taglineCoop: 'Niveles Cooperativos 2 Jugadores',
    paused: 'EN PAUSA',
    resume: 'REANUDAR',
    restartRun: 'REINICIAR',
    mainMenu: 'MENÚ PRINCIPAL',
    splattered: '¡APLASTADO!',
    score: 'Puntos',
    level: 'Nivel',
    best: 'Mejor',
    topRuns: 'Mejores Carreras',
    playAgain: 'JUGAR DE NUEVO',
    keepRunning: 'SEGUIR CORRIENDO',
    nextStage: 'SIGUIENTE FASE ▶',
    reviveAd: '▶ REVIVIR + ESCUDO',
    doubleScoreAd: '▶ PUNTOS X2',
    adLoading: 'CARGANDO ANUNCIO...',
    adUnavailable: 'ANUNCIO NO DISPONIBLE',
    reviveCallout: '¡SEGUNDA OPORTUNIDAD! ¡ESCUDO!',
    doubleScoreCallout: '¡PUNTUACIÓN X2 APLICADA!',
    newRecord: '★ NUEVO RÉCORD ★',
  },
  pt: {
    loading: 'CARREGANDO ARENA...',
    play: 'JOGAR',
    customize: '✦ PERSONALIZAR',
    customizeSlimes: '✦ PERSONALIZAR SLIMES',
    leaderboards: '🏆 PLACAR',
    coopBoards: '🏆 PLACAR CO-OP',
    modeSolo: 'SOLO (ESPELHO)',
    modeCoop: 'CO-OP 2J',
    taglineSolo: 'Corrida Dupla Espelhada',
    taglineCoop: 'Fases Cooperativas 2 Jogadores',
    paused: 'PAUSADO',
    resume: 'CONTINUAR',
    restartRun: 'REINICIAR',
    mainMenu: 'MENU PRINCIPAL',
    splattered: 'ESMAGADO!',
    score: 'Pontos',
    level: 'Nível',
    best: 'Recorde',
    topRuns: 'Melhores Corridas',
    playAgain: 'JOGAR DE NOVO',
    keepRunning: 'CONTINUAR',
    nextStage: 'PRÓXIMA FASE ▶',
    reviveAd: '▶ REVIVER + ESCUDO',
    doubleScoreAd: '▶ PONTOS 2X',
    adLoading: 'CARREGANDO ANÚNCIO...',
    adUnavailable: 'ANÚNCIO INDISPONÍVEL',
    reviveCallout: 'SEGUNDA CHANCE! ESCUDO!',
    doubleScoreCallout: 'PONTUAÇÃO 2X APLICADA!',
    newRecord: '★ NOVO RECORDE ★',
  },
  fr: {
    loading: 'CHARGEMENT...',
    play: 'JOUER',
    customize: '✦ PERSONNALISER',
    customizeSlimes: '✦ PERSONNALISER SLIMES',
    leaderboards: '🏆 CLASSEMENT',
    coopBoards: '🏆 CLASSEMENT CO-OP',
    modeSolo: 'SOLO (MIROIR)',
    modeCoop: 'CO-OP 2J',
    taglineSolo: 'Course Double en Miroir',
    taglineCoop: 'Niveaux Coopératifs 2 Joueurs',
    paused: 'PAUSE',
    resume: 'REPRENDRE',
    restartRun: 'RECOMMENCER',
    mainMenu: 'MENU PRINCIPAL',
    splattered: 'ÉCRASÉ !',
    score: 'Score',
    level: 'Niveau',
    best: 'Record',
    topRuns: 'Meilleurs Runs',
    playAgain: 'REJOUER',
    keepRunning: 'CONTINUER',
    nextStage: 'STAGE SUIVANT ▶',
    reviveAd: '▶ REVIVRE + BOUCLIER',
    doubleScoreAd: '▶ SCORE X2',
    adLoading: 'CHARGEMENT PUB...',
    adUnavailable: 'PUBLICITÉ INDISPONIBLE',
    reviveCallout: 'SECONDE CHANCE ! BOUCLIER !',
    doubleScoreCallout: 'SCORE DOUBLÉ X2 !',
    newRecord: '★ NOUVEAU RECORD ★',
  },
  de: {
    loading: 'ARENA WIRD GELADEN...',
    play: 'SPIELEN',
    customize: '✦ ANPASSEN',
    customizeSlimes: '✦ SLIMES ANPASSEN',
    leaderboards: '🏆 RANGLISTE',
    coopBoards: '🏆 KOOP-RANGLISTE',
    modeSolo: 'SOLO (SPIEGEL)',
    modeCoop: '2P KOOP',
    taglineSolo: 'Gespiegelter Dual-Lane-Runner',
    taglineCoop: '2-Spieler Koop-Stages',
    paused: 'PAUSE',
    resume: 'FORTSETZEN',
    restartRun: 'NEUSTART',
    mainMenu: 'HAUPTMENÜ',
    splattered: 'ZERPLATZT!',
    score: 'Punkte',
    level: 'Level',
    best: 'Bestwert',
    topRuns: 'Beste Läufe',
    playAgain: 'NOCHMAL',
    keepRunning: 'WEITERLAUFEN',
    nextStage: 'NÄCHSTE STAGE ▶',
    reviveAd: '▶ WEITER + SCHILD',
    doubleScoreAd: '▶ 2X PUNKTE',
    adLoading: 'WERBUNG LÄDT...',
    adUnavailable: 'WERBUNG NICHT VERFÜGBAR',
    reviveCallout: 'ZWEITE CHANCE! PRISMENSCHILD!',
    doubleScoreCallout: '2X PUNKTEBONUS AKTIVIERT!',
    newRecord: '★ NEUER REKORD ★',
  },
  ja: {
    loading: '読み込み中...',
    play: 'プレイ',
    customize: '✦ カスタマイズ',
    customizeSlimes: '✦ スライム設定',
    leaderboards: '🏆 ランキング',
    coopBoards: '🏆 協力ランキング',
    modeSolo: 'ソロ (ミラー)',
    modeCoop: '2人協力',
    taglineSolo: 'ミラーデュアルレーン・ランナー',
    taglineCoop: '2人協力スプリットステージ',
    paused: '一時停止',
    resume: '再開',
    restartRun: 'やり直す',
    mainMenu: 'メインメニュー',
    splattered: 'クラッシュ！',
    score: 'スコア',
    level: 'レベル',
    best: 'ベスト',
    topRuns: 'ハイスコア',
    playAgain: 'もう一度プレイ',
    keepRunning: '走り続ける',
    nextStage: '次のステージ ▶',
    reviveAd: '▶ 復活 + シールド',
    doubleScoreAd: '▶ スコア2倍',
    adLoading: '広告を読み込み中...',
    adUnavailable: '広告を利用できません',
    reviveCallout: '復活！プリズムシールド発動！',
    doubleScoreCallout: 'スコア2倍ボーナス！',
    newRecord: '★ 新記録 ★',
  },
  ko: {
    loading: '로딩 중...',
    play: '플레이',
    customize: '✦ 꾸미기',
    customizeSlimes: '✦ 슬라임 꾸미기',
    leaderboards: '🏆 순위표',
    coopBoards: '🏆 협동 순위표',
    modeSolo: '솔로 (미러)',
    modeCoop: '2인 협동',
    taglineSolo: '미러 듀얼 레인 러너',
    taglineCoop: '2인 협동 분할 스테이지',
    paused: '일시정지',
    resume: '계속하기',
    restartRun: '다시 시작',
    mainMenu: '메인 메뉴',
    splattered: '충돌!',
    score: '점수',
    level: '레벨',
    best: '최고',
    topRuns: '최고 기록',
    playAgain: '다시 플레이',
    keepRunning: '계속 달리기',
    nextStage: '다음 스테이지 ▶',
    reviveAd: '▶ 부활 + 실드',
    doubleScoreAd: '▶ 점수 2배',
    adLoading: '광고 로딩 중...',
    adUnavailable: '광고를 불러올 수 없습니다',
    reviveCallout: '부활! 프리즘 실드 발동!',
    doubleScoreCallout: '점수 2배 보너스 적용!',
    newRecord: '★ 신기록 ★',
  },
  zh: {
    loading: '正在加载...',
    play: '开始游戏',
    customize: '✦ 外观定制',
    customizeSlimes: '✦ 定制史莱姆',
    leaderboards: '🏆 排行榜',
    coopBoards: '🏆 双人榜',
    modeSolo: '单人 (镜像)',
    modeCoop: '双人合作',
    taglineSolo: '双轨镜像果冻跑酷',
    taglineCoop: '双人分控合作关卡',
    paused: '已暂停',
    resume: '继续游戏',
    restartRun: '重新开始',
    mainMenu: '主菜单',
    splattered: '撞碎了！',
    score: '分数',
    level: '等级',
    best: '最高分',
    topRuns: '最佳成绩',
    playAgain: '再来一局',
    keepRunning: '继续奔跑',
    nextStage: '下一关 ▶',
    reviveAd: '▶ 复活 + 护盾',
    doubleScoreAd: '▶ 双倍得分',
    adLoading: '正在加载广告...',
    adUnavailable: '暂无可用广告',
    reviveCallout: '复活成功！棱镜护盾激活！',
    doubleScoreCallout: '双倍分数奖励已生效！',
    newRecord: '★ 新纪录 ★',
  },
};

let activeLocaleTag = 'en';
let activeStrings: UiStrings = EN_STRINGS;

export function setActiveLocale(bcp47Tag: string): UiStrings {
  const clean = typeof bcp47Tag === 'string' ? bcp47Tag.trim() : '';
  activeLocaleTag = clean || 'en';
  const base = activeLocaleTag.toLowerCase().split(/[-_]/)[0];
  const overrides = LOCALE_OVERRIDES[base];
  activeStrings = overrides ? { ...EN_STRINGS, ...overrides } : EN_STRINGS;
  return activeStrings;
}

export function getActiveLocale(): string {
  return activeLocaleTag;
}

export function getUiStrings(): UiStrings {
  return activeStrings;
}
