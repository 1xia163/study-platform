<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import BaseModal from '@/components/BaseModal.vue'
import PageHeader from '@/components/PageHeader.vue'
import { FOCUS_DEFAULTS, FOCUS_LIMITS, useFocusStore } from '@/stores/focus'
import { useTaskStore } from '@/stores/task'
import { formatClock, formatHourMinute } from '@/utils/date'

const route = useRoute()
const router = useRouter()
const focusStore = useFocusStore()
const taskStore = useTaskStore()
const kittenSrc = `${import.meta.env.BASE_URL}illustrations/kitten-napping.webp`

const setup = reactive({
  taskId: '',
  focusMinutes: FOCUS_DEFAULTS.focusMinutes,
  breakMinutes: FOCUS_DEFAULTS.breakMinutes,
  rounds: FOCUS_DEFAULTS.rounds,
})

const errors = reactive({
  focusMinutes: '',
  breakMinutes: '',
  rounds: '',
})

const restoring = ref(false)
const endOpen = ref(false)
const endMessage = ref('')
const startedAtText = ref('')

const openTasks = computed(() => taskStore.tasks.filter((task) => !task.isCompleted))
const timer = computed(() => focusStore.timer)
const running = computed(() => focusStore.isRunning)
const paused = computed(() => focusStore.isPaused)
const done = computed(() => focusStore.isDone)
const idle = computed(() => timer.value.status === 'idle')

const linkedTask = computed(
  () => taskStore.tasks.find((task) => task.taskId === timer.value.taskId) ?? null,
)
const courseText = computed(() => timer.value.course || linkedTask.value?.course || '独立专注')
const clockText = computed(() => formatClock(focusStore.remainingSeconds))
const roundText = computed(() => `第 ${timer.value.currentRound} / ${timer.value.rounds} 轮`)
const progressPercent = computed(() => Math.round(focusStore.phaseProgress * 100))
const todaySessions = computed(() => {
  const today = new Date().toDateString()
  return focusStore.recentSessions.filter(
    (session) => new Date(session.endedAt).toDateString() === today,
  )
})
const todayMinutes = computed(() =>
  todaySessions.value.reduce((sum, session) => sum + session.durationMinutes, 0),
)

// 左侧时钟栏：与计时器共用同一个 500ms 定时器推进
const clockNow = ref(new Date())
const clockTime = computed(() => {
  const date = clockNow.value
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
})
const clockDate = computed(() => {
  const date = clockNow.value
  return `${date.getMonth() + 1}月${date.getDate()}日 周${'日一二三四五六'[date.getDay()]}`
})
const clockRingDash = computed(() => {
  const date = clockNow.value
  const portion = (date.getMinutes() * 60 + date.getSeconds()) / 3600
  return `${(portion * 553).toFixed(1)} 553`
})

const dialTicks = Array.from({ length: 12 }, (_, index) => {
  const angle = ((index * 30 - 90) * Math.PI) / 180
  return {
    x1: 100 + 70 * Math.cos(angle),
    y1: 100 + 70 * Math.sin(angle),
    x2: 100 + 78 * Math.cos(angle),
    y2: 100 + 78 * Math.sin(angle),
  }
})

function dateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function heatLevel(minutes) {
  if (!minutes) return 0
  if (minutes < 25) return 1
  if (minutes < 60) return 2
  if (minutes < 120) return 3
  return 4
}

const monthTitle = computed(() => `${new Date().getMonth() + 1}月专注记录`)

/** 当月日历热力图：行 = 周，列 = 周一至周日；非本月日期用 null 占位，不画方块 */
const heatmapWeeks = computed(() => {
  const minutesByDay = new Map()
  for (const session of focusStore.sessions) {
    const date = new Date(session.endedAt)
    if (Number.isNaN(date.getTime())) continue
    const key = dateKey(date)
    minutesByDay.set(key, (minutesByDay.get(key) ?? 0) + (Number(session.durationMinutes) || 0))
  }

  const today = new Date()
  const year = today.getFullYear()
  const month = today.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  // 按周一为一周起点，算出 1 号前面需要留空的格数
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7

  const cells = Array.from({ length: leadingBlanks }, () => null)
  for (let dayNumber = 1; dayNumber <= daysInMonth; dayNumber += 1) {
    const date = new Date(year, month, dayNumber)
    const minutes = minutesByDay.get(dateKey(date)) ?? 0
    cells.push({
      key: dateKey(date),
      minutes,
      level: heatLevel(minutes),
      isFuture: date > today,
      label: `${month + 1}月${dayNumber}日`,
    })
  }
  while (cells.length % 7 !== 0) cells.push(null)

  const weeks = []
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push({ key: `week-${index / 7}`, days: cells.slice(index, index + 7) })
  }
  return weeks
})

const heatmapStats = computed(() => {
  const days = heatmapWeeks.value
    .flatMap((week) => week.days)
    .filter((day) => day && !day.isFuture)
  return {
    minutes: days.reduce((sum, day) => sum + day.minutes, 0),
    activeDays: days.filter((day) => day.minutes > 0).length,
  }
})

function readQueryTask() {
  const taskId = typeof route.query.taskId === 'string' ? route.query.taskId : ''
  if (!taskId) return
  const task = taskStore.tasks.find((item) => item.taskId === taskId)
  if (task) setup.taskId = task.taskId
}

function syncSetupFromTimer() {
  const current = timer.value
  setup.focusMinutes = current.focusMinutes
  setup.breakMinutes = current.breakMinutes
  setup.rounds = current.rounds
  setup.taskId = current.taskId ?? ''
}

// 先同步持久化的设置；待开始时再用 query 里的 taskId 覆盖预选任务
syncSetupFromTimer()
if (idle.value) readQueryTask()

let ticker = null
onMounted(() => {
  if (running.value || paused.value) {
    // 恢复持久化的计时状态，先给一个短暂的恢复态，避免直接闪出运行中的界面
    restoring.value = true
    window.setTimeout(() => {
      restoring.value = false
    }, 300)
  }
  ticker = window.setInterval(() => {
    focusStore.tick()
    clockNow.value = new Date()
  }, 500)
})

onBeforeUnmount(() => {
  if (ticker) window.clearInterval(ticker)
})

function clearErrors() {
  Object.keys(errors).forEach((key) => {
    errors[key] = ''
  })
}

function validateNumber(field, value, label) {
  const limit = FOCUS_LIMITS[field]
  const number = Number(value)
  if (!Number.isFinite(number) || !Number.isInteger(number)) {
    errors[field] = `请填写${label}的整数分钟数`
    return false
  }
  if (number < limit.min || number > limit.max) {
    errors[field] = `${label}需在 ${limit.min}–${limit.max} 之间`
    return false
  }
  return true
}

function validateSetup() {
  clearErrors()
  const focusOk = validateNumber('focusMinutes', setup.focusMinutes, '学习时长')
  const breakOk = validateNumber('breakMinutes', setup.breakMinutes, '休息时长')
  const roundOk = validateNumber('rounds', setup.rounds, '轮数')
  return focusOk && breakOk && roundOk
}

function start() {
  if (!validateSetup()) return

  const task = openTasks.value.find((item) => item.taskId === setup.taskId)
  focusStore.setDurations({
    focusMinutes: Number(setup.focusMinutes),
    breakMinutes: Number(setup.breakMinutes),
    rounds: Number(setup.rounds),
  })
  focusStore.startTimer({
    taskId: task ? task.taskId : null,
    course: task ? task.course : '',
  })
  startedAtText.value = formatHourMinute(Date.now())
}

function pause() {
  focusStore.pauseTimer()
}

function resume() {
  focusStore.resumeTimer()
}

function askEnd() {
  endOpen.value = true
}

function confirmEnd() {
  const recorded = focusStore.endEarly()
  endOpen.value = false
  syncSetupFromTimer()
  endMessage.value = recorded
    ? '已结束本次专注，未完成的部分不计入时长。'
    : '已结束本次专注，本次时长不足一分钟，未生成记录。'
}

function again() {
  focusStore.resetTimer()
  syncSetupFromTimer()
  endMessage.value = ''
}

function writeNote() {
  const query = {}
  if (timer.value.taskId) query.taskId = timer.value.taskId
  if (timer.value.course) query.course = timer.value.course
  const task = linkedTask.value
  if (task?.knowledgePoint) query.knowledgePoint = task.knowledgePoint
  if (task?.title) query.title = `${task.title} · 专注笔记`
  router.push({ name: 'note-new', query })
}

function backToTask() {
  if (timer.value.taskId) router.push({ name: 'plan' })
  else router.push({ name: 'home' })
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="专注学习"
      desc="设定专注时段，记录学习时长。"
      art="书桌与专注时钟"
      art-src="/illustrations/p05-focus-desk.png"
      backdrop="snow"
    />

    <div class="focus-layout">
      <aside class="card clock-card">
        <svg class="clock-card__leaves" viewBox="0 0 130 100" aria-hidden="true">
          <path d="M-5 8 Q28 12 52 38" fill="none" stroke="var(--c-green)" stroke-width="2" />
          <ellipse cx="18" cy="13" rx="11" ry="5" fill="var(--c-green)" transform="rotate(18 18 13)" />
          <ellipse cx="36" cy="22" rx="10" ry="5" fill="var(--c-green)" transform="rotate(34 36 22)" />
          <ellipse cx="52" cy="38" rx="9" ry="4.5" fill="var(--c-green)" transform="rotate(52 52 38)" />
          <ellipse cx="8" cy="30" rx="8" ry="4" fill="var(--c-green-soft)" transform="rotate(-38 8 30)" />
          <ellipse cx="30" cy="6" rx="8" ry="4" fill="var(--c-green-soft)" transform="rotate(-12 30 6)" />
        </svg>

        <div class="clock-card__dial">
          <svg viewBox="0 0 200 200" class="clock-dial" aria-hidden="true">
            <circle cx="100" cy="100" r="88" fill="none" stroke="var(--c-heat-1)" stroke-width="7" />
            <circle
              cx="100"
              cy="100"
              r="88"
              fill="none"
              stroke="var(--c-green)"
              stroke-width="7"
              stroke-linecap="round"
              :stroke-dasharray="clockRingDash"
              transform="rotate(-90 100 100)"
            />
            <line
              v-for="(tick, index) in dialTicks"
              :key="index"
              :x1="tick.x1"
              :y1="tick.y1"
              :x2="tick.x2"
              :y2="tick.y2"
              stroke="var(--c-border-strong)"
              stroke-width="2"
              stroke-linecap="round"
            />
          </svg>
          <div class="clock-dial__center">
            <p class="clock-dial__time">{{ clockTime }}</p>
            <p class="clock-dial__date">{{ clockDate }}</p>
          </div>
        </div>

        <div class="clock-card__quote">
          <p>专注是最温柔的自律，<br />也是最踏实的进步。</p>
        </div>

        <svg class="clock-card__art" viewBox="0 0 220 150" aria-hidden="true">
          <path d="M12 132 H208" stroke="var(--c-border-strong)" stroke-width="3" stroke-linecap="round" />
          <rect x="24" y="118" width="72" height="12" rx="2" fill="var(--c-mastery-none)" />
          <rect x="32" y="107" width="62" height="11" rx="2" fill="var(--c-green-soft)" />
          <rect x="28" y="97" width="54" height="10" rx="2" fill="var(--c-accent)" opacity="0.7" />
          <path d="M108 112 h26 v20 a13 13 0 0 1 -26 0 z" fill="var(--c-surface)" stroke="var(--c-border-strong)" stroke-width="2" />
          <path d="M134 117 a8 8 0 0 1 0 14" fill="none" stroke="var(--c-border-strong)" stroke-width="2.5" />
          <path d="M115 104 q5 -7 0 -13" fill="none" stroke="var(--c-text-muted)" stroke-width="2" opacity="0.45" />
          <path d="M126 104 q5 -7 0 -13" fill="none" stroke="var(--c-text-muted)" stroke-width="2" opacity="0.45" />
          <path d="M155 60 Q178 43 199 62 L188 82 Q172 71 158 82 Z" fill="var(--c-green)" />
          <path d="M180 82 v42" stroke="var(--c-green)" stroke-width="4" stroke-linecap="round" />
          <ellipse cx="180" cy="127" rx="19" ry="5" fill="var(--c-green)" />
          <ellipse cx="46" cy="88" rx="10" ry="4.5" fill="var(--c-green)" transform="rotate(-28 46 88)" />
          <ellipse cx="58" cy="82" rx="9" ry="4" fill="var(--c-green-soft)" transform="rotate(24 58 82)" />
        </svg>
      </aside>

      <div class="focus-layout__main">
        <div v-if="restoring" class="card card--soft focus-restoring" aria-live="polite">
          正在恢复上次的计时…
        </div>

    <!-- 待开始：设置区 -->
    <section v-if="idle && !restoring" class="card focus-setup study-bookmark">
      <h2 class="section-title">开始一次专注</h2>

      <div class="field">
        <label class="field__label" for="focus-task">关联任务</label>
        <select id="focus-task" v-model="setup.taskId" class="select">
          <option value="">独立专注（不关联任务）</option>
          <option v-for="task in openTasks" :key="task.taskId" :value="task.taskId">
            {{ task.title }} · {{ task.course }}
          </option>
        </select>
      </div>

      <div class="focus-setup__row">
        <div class="field">
          <label class="field__label" for="focus-minutes">学习时长（分钟）</label>
          <input
            id="focus-minutes"
            v-model="setup.focusMinutes"
            class="input"
            :class="{ 'input--invalid': errors.focusMinutes }"
            type="number"
            :min="FOCUS_LIMITS.focusMinutes.min"
            :max="FOCUS_LIMITS.focusMinutes.max"
            @input="errors.focusMinutes = ''"
          />
          <p v-if="errors.focusMinutes" class="field__error">{{ errors.focusMinutes }}</p>
        </div>

        <div class="field">
          <label class="field__label" for="break-minutes">休息时长（分钟）</label>
          <input
            id="break-minutes"
            v-model="setup.breakMinutes"
            class="input"
            :class="{ 'input--invalid': errors.breakMinutes }"
            type="number"
            :min="FOCUS_LIMITS.breakMinutes.min"
            :max="FOCUS_LIMITS.breakMinutes.max"
            @input="errors.breakMinutes = ''"
          />
          <p v-if="errors.breakMinutes" class="field__error">{{ errors.breakMinutes }}</p>
        </div>

        <div class="field">
          <label class="field__label" for="focus-rounds">轮数</label>
          <input
            id="focus-rounds"
            v-model="setup.rounds"
            class="input"
            :class="{ 'input--invalid': errors.rounds }"
            type="number"
            :min="FOCUS_LIMITS.rounds.min"
            :max="FOCUS_LIMITS.rounds.max"
            @input="errors.rounds = ''"
          />
          <p v-if="errors.rounds" class="field__error">{{ errors.rounds }}</p>
        </div>
      </div>

      <button class="btn btn--primary btn--block" type="button" @click="start">
        开始专注
      </button>

      <p v-if="endMessage" class="small muted focus-note">{{ endMessage }}</p>
    </section>

    <!-- 计时中 / 暂停 -->
    <section v-if="(running || paused) && !restoring" class="card focus-clock study-bookmark">
      <p class="focus-clock__phase">
        {{ focusStore.phaseLabel }}
        <span class="focus-clock__round">{{ roundText }}</span>
      </p>
      <p class="focus-clock__time">{{ clockText }}</p>
      <p class="small muted">
        {{ courseText }}
        <template v-if="linkedTask"> · 任务「{{ linkedTask.title }}」</template>
        <template v-if="startedAtText"> · 开始于 {{ startedAtText }}</template>
      </p>

      <div
        class="focus-clock__progress"
        role="progressbar"
        :aria-valuenow="progressPercent"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <span :style="{ width: progressPercent + '%' }" />
      </div>

      <div class="focus-clock__actions">
        <button v-if="running" class="btn btn--sm btn--ghost" type="button" @click="pause">
          暂停
        </button>
        <button v-else class="btn btn--sm btn--green" type="button" @click="resume">继续</button>
        <button class="btn btn--sm btn--danger" type="button" @click="askEnd">提前结束</button>
      </div>

      <p v-if="paused" class="small muted focus-note">已暂停，剩余时间会保留。</p>
    </section>

    <!-- 全部轮次结束 -->
    <section v-if="done && !restoring" class="card focus-done">
      <h2 class="section-title">本轮专注完成</h2>
      <p class="small muted">
        共完成 {{ timer.rounds }} 轮学习；今天累计记录 {{ todayMinutes }} 分钟。
      </p>

      <div class="focus-done__actions">
        <button class="btn btn--sm btn--primary" type="button" @click="again">再来一轮</button>
        <button class="btn btn--sm btn--ghost" type="button" @click="writeNote">记录笔记</button>
        <button class="btn btn--sm btn--ghost" type="button" @click="backToTask">
          {{ timer.taskId ? '返回任务' : '返回首页' }}
        </button>
      </div>
    </section>

    <section class="card focus-history">
      <h2 class="section-title focus-history__title">
        今天的专注记录
        <img class="study-kitten" :src="kittenSrc" alt="" width="56" height="48" />
      </h2>
      <p v-if="!todaySessions.length" class="small muted">今天还没有完成的学习时段。</p>
      <ul v-else class="focus-history__list">
        <li v-for="session in todaySessions" :key="session.sessionId" class="focus-history__item">
          <span>{{ formatHourMinute(session.endedAt) }}</span>
          <span class="muted">{{ session.course || '独立专注' }}</span>
          <span>{{ session.durationMinutes }} 分钟</span>
        </li>
      </ul>
        <p class="small muted focus-note">本周累计 {{ focusStore.weeklyFocusMinutes }} 分钟。</p>
      </section>
      </div>

      <aside class="card focus-heatmap">
        <h2 class="section-title">{{ monthTitle }}</h2>
        <p class="small muted">
          本月累计 {{ heatmapStats.minutes }} 分钟 / 专注 {{ heatmapStats.activeDays }} 天
        </p>

        <div class="heatmap">
          <div class="heatmap__weekdays" aria-hidden="true">
            <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
          </div>
          <div class="heatmap__grid">
            <div v-for="week in heatmapWeeks" :key="week.key" class="heatmap__col">
              <template
                v-for="(day, dayIndex) in week.days"
                :key="day ? day.key : `${week.key}-blank-${dayIndex}`"
              >
                <span
                  v-if="day"
                  class="heatmap__cell"
                  :class="[
                    `heatmap__cell--${day.level}`,
                    { 'heatmap__cell--future': day.isFuture },
                  ]"
                  :title="`${day.label} · ${day.minutes} 分钟`"
                />
                <span v-else class="heatmap__blank" aria-hidden="true" />
              </template>
            </div>
          </div>
        </div>

        <div class="heatmap__legend" aria-hidden="true">
          <span>少</span>
          <span v-for="level in 5" :key="level" class="heatmap__cell" :class="`heatmap__cell--${level - 1}`" />
          <span>多</span>
        </div>
        <p class="small muted">每格代表本月的一天，颜色越深表示当天专注时长越长。</p>
      </aside>
    </div>

    <BaseModal
      v-model="endOpen"
      title="提前结束本次专注？"
      desc="未完成的部分不会计入已完成时长。"
      size="sm"
    >
      <p class="small muted">已学习的时间会按整分钟记录，休息时间不计入。</p>

      <template #footer>
        <button class="btn btn--sm btn--ghost" type="button" @click="endOpen = false">
          继续专注
        </button>
        <button class="btn btn--sm btn--danger" type="button" @click="confirmEnd">
          确定结束
        </button>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.focus-restoring {
  margin-bottom: var(--sp-2);
  color: var(--c-green);
  font-size: var(--fs-sub);
}

.focus-setup,
.focus-clock,
.focus-done,
.focus-history {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin-bottom: var(--sp-3);
}

.focus-setup__row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--sp-2);
}

.focus-history__title {
  display: flex;
  align-items: center;
  gap: var(--sp-1);
}

.focus-clock {
  align-items: center;
  text-align: center;
}

.focus-clock__phase {
  display: flex;
  align-items: center;
  gap: var(--sp-1);
  color: var(--c-green);
  font-size: var(--fs-section);
}

.focus-clock__round {
  padding: 2px 10px;
  border-radius: var(--r-tag);
  background: var(--c-green-soft);
  font-size: var(--fs-sub);
}

.focus-clock__time {
  font-size: var(--fs-hero);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.focus-clock__progress {
  width: 100%;
  height: 8px;
  overflow: hidden;
  border-radius: var(--r-tag);
  background: var(--c-green-soft);
}

.focus-clock__progress span {
  display: block;
  height: 100%;
  background: var(--c-green);
  transition: width 0.3s linear;
}

.focus-clock__actions,
.focus-done__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--sp-2);
}

.focus-note {
  margin: 0;
}

.focus-history__list {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}

.focus-history__item {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-2);
  padding-bottom: var(--sp-1);
  border-bottom: 1px solid var(--c-border);
  font-size: var(--fs-sub);
}

.focus-history__item:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.focus-layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr) 320px;
  gap: var(--sp-3);
  align-items: start;
}

.clock-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-3);
  min-height: 560px;
  overflow: hidden;
  padding: var(--sp-4) var(--sp-2) var(--sp-2);
  border-color: transparent;
  background: linear-gradient(180deg, var(--c-surface) 0%, var(--c-bg) 100%);
}

.clock-card__leaves {
  position: absolute;
  top: 0;
  left: 0;
  width: 120px;
  height: 92px;
  pointer-events: none;
}

.clock-card__dial {
  position: relative;
  width: 190px;
  height: 190px;
  margin-top: var(--sp-2);
}

.clock-dial {
  display: block;
  width: 100%;
  height: 100%;
}

.clock-dial__center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.clock-dial__time {
  font-size: 34px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.clock-dial__date {
  color: var(--c-text-muted);
  font-size: var(--fs-sub);
}

.clock-card__quote {
  position: relative;
  width: 100%;
  padding: var(--sp-2);
  border-radius: var(--r-card);
  background: var(--c-surface);
  box-shadow: var(--shadow-card);
  color: var(--c-text-muted);
  font-size: var(--fs-sub);
  line-height: 1.7;
  text-align: center;
}

.clock-card__quote::before {
  content: '"';
  display: block;
  height: 20px;
  color: var(--c-green);
  font-size: 34px;
  line-height: 1;
}

.clock-card__art {
  width: 100%;
  max-width: 220px;
  margin-top: auto;
}

.focus-layout__main {
  width: 100%;
  max-width: 640px;
  justify-self: center;
}

.focus-layout__main > :last-child {
  margin-bottom: 0;
}

.focus-heatmap {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}

.heatmap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: var(--sp-1) 0;
  overflow-x: auto;
}

.heatmap__weekdays {
  display: grid;
  grid-template-columns: repeat(7, 24px);
  gap: 6px;
  color: var(--c-text-muted);
  font-size: 11px;
  line-height: 16px;
  text-align: center;
}

.heatmap__grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.heatmap__col {
  display: grid;
  grid-template-columns: repeat(7, 24px);
  gap: 6px;
}

.heatmap__cell {
  display: block;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  background: var(--c-heat-0);
}

/* 月首之前的空位：只占位、不画方块 */
.heatmap__blank {
  display: block;
  width: 24px;
  height: 24px;
}

.heatmap__cell--0 {
  box-shadow: inset 0 0 0 1px var(--c-border);
}

.heatmap__cell--1 {
  background: var(--c-heat-1);
}

.heatmap__cell--2 {
  background: var(--c-heat-2);
}

.heatmap__cell--3 {
  background: var(--c-heat-3);
}

.heatmap__cell--4 {
  background: var(--c-heat-4);
}

.heatmap__cell--future {
  opacity: 0.3;
}

.heatmap__legend {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--c-text-muted);
  font-size: var(--fs-sub);
}

.heatmap__legend .heatmap__cell {
  width: 14px;
  height: 14px;
  border-radius: 3px;
}

@media (max-width: 1023px) {
  .focus-layout {
    grid-template-columns: 240px minmax(0, 1fr);
  }

  .focus-heatmap {
    grid-column: 1 / -1;
  }
}

@media (max-width: 767px) {
  .focus-layout {
    grid-template-columns: 1fr;
  }

  .focus-heatmap {
    grid-column: auto;
  }

  .clock-card {
    min-height: 0;
  }

  .focus-setup__row {
    grid-template-columns: 1fr;
  }

  .focus-clock__time {
    font-size: clamp(48px, 18vw, 96px);
  }
}
</style>
