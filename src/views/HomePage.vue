<script setup>
import { computed, onMounted, ref } from 'vue'

import EmptyState from '@/components/EmptyState.vue'
import MasteryTag from '@/components/MasteryTag.vue'
import { useFocusStore } from '@/stores/focus'
import { useNoteStore } from '@/stores/note'
import { useTaskStore } from '@/stores/task'
import { formatHourMinute, formatMonthDay, isOverdue, todayString, weekdayLabel } from '@/utils/date'

const taskStore = useTaskStore()
const noteStore = useNoteStore()
const focusStore = useFocusStore()

const loadState = ref('loading')

const today = todayString()

const overdueTasks = computed(() => taskStore.overdueTasks)
const todayTasks = computed(() =>
  taskStore.tasks
    .filter((task) => !task.isCompleted && !isOverdue(task.deadline, task.isCompleted))
    .sort((left, right) => (left.deadline < right.deadline ? -1 : 1)),
)
const hasPendingTasks = computed(() => todayTasks.value.length > 0 || overdueTasks.value.length > 0)

const totalCount = computed(() => taskStore.totalCount)
const completedCount = computed(() => taskStore.completedCount)
const progressPercent = computed(() =>
  totalCount.value === 0 ? 0 : Math.round((completedCount.value / totalCount.value) * 100),
)

const weeklyFocusMinutes = computed(() => focusStore.weeklyFocusMinutes)
const recentSessions = computed(() => focusStore.recentSessions.slice(0, 3))

const recentNotes = computed(() =>
  [...noteStore.notes].sort((left, right) => right.updatedAt - left.updatedAt).slice(0, 3),
)
const reviewNotes = computed(() =>
  noteStore.notes.filter((note) => note.mastery === 'none').slice(0, 3),
)

const todayLabel = computed(() => `${formatMonthDay(today)} · ${weekdayLabel()}`)
const pendingCount = computed(() => todayTasks.value.length + overdueTasks.value.length)
const heroArtSrc = `${import.meta.env.BASE_URL}illustrations/p01-home-campus-panorama.jpg`
const kittenSrc = `${import.meta.env.BASE_URL}illustrations/kitten-reading.webp`

let loadTimer = null
function load() {
  loadState.value = 'loading'
  if (loadTimer) window.clearTimeout(loadTimer)
  loadTimer = window.setTimeout(() => {
    try {
      // 触发一次各 store 的读取，尽早暴露数据结构问题
      void taskStore.tasks.length
      void noteStore.notes.length
      void focusStore.sessions.length
      loadState.value = 'ready'
    } catch {
      loadState.value = 'error'
    }
  }, 300)
}

onMounted(load)

function reviewTaskLink(note) {
  const query = { action: 'new', title: `复习：${note.title}` }
  if (note.course) query.course = note.course
  if (note.knowledgePoint) query.knowledgePoint = note.knowledgePoint
  return { name: 'plan', query }
}
</script>

<template>
  <div class="page">
    <section class="home-hero study-banner">
      <div class="home-hero__text">
        <div class="home-hero__date">
          <p class="small muted">今天是 {{ todayLabel }}</p>
          <img class="study-kitten" :src="kittenSrc" alt="" width="56" height="48" />
        </div>
        <h1 class="home-hero__title study-heading">我的<span>学习校园</span></h1>
        <p class="home-hero__intro muted">查看今日任务和近期学习进度。</p>
        <div class="home-hero__meta">
          <p>
            今日待办 <strong>{{ pendingCount }}</strong> 项
            <template v-if="overdueTasks.length">· 逾期 {{ overdueTasks.length }} 项</template>
          </p>
          <p>本周专注 <strong>{{ weeklyFocusMinutes }}</strong> 分钟 · 已完成 {{ progressPercent }}%</p>
        </div>
        <div class="home-hero__actions">
          <RouterLink class="btn btn--primary" :to="{ name: 'focus' }">继续学习</RouterLink>
          <RouterLink class="btn btn--ghost" :to="{ name: 'plan' }">查看计划</RouterLink>
        </div>
      </div>
      <div class="home-hero__art" aria-hidden="true">
        <img :src="heroArtSrc" alt="" />
      </div>
    </section>

    <div v-if="loadState === 'loading'" class="stack" aria-busy="true" aria-label="首页数据加载中">
      <div v-for="n in 3" :key="n" class="card skeleton-card">
        <span class="skeleton-line skeleton-line--title" />
        <span class="skeleton-line skeleton-line--meta" />
      </div>
    </div>

    <EmptyState
      v-else-if="loadState === 'error'"
      variant="error"
      title="首页数据读取失败"
      desc="本地数据暂时读不出来，可以重试一次。"
    >
      <button class="btn btn--sm btn--primary" type="button" @click="load">重新加载</button>
    </EmptyState>

    <template v-else>
      <div class="home-board">
        <section class="card home-board__col">
          <div class="home-board__head">
            <h2 class="section-title">今日任务</h2>
            <RouterLink class="btn btn--sm btn--ghost" :to="{ name: 'plan' }">查看全部</RouterLink>
          </div>
          <EmptyState
            v-if="!hasPendingTasks"
            variant="empty"
            compact
            title="今天没有待办任务"
            desc="可以新建一个任务，或者去专注学习一会儿。"
          >
            <RouterLink class="btn btn--sm btn--primary" :to="{ name: 'plan', query: { action: 'new' } }">
              新建任务
            </RouterLink>
          </EmptyState>
          <template v-else>
            <div v-if="overdueTasks.length" class="home-sub">
              <p class="home-sub__title small">已逾期 {{ overdueTasks.length }} 条</p>
              <ul class="home-list">
                <li v-for="task in overdueTasks" :key="task.taskId" class="home-list__item">
                  <span class="home-list__title">{{ task.title }}</span>
                  <span class="small muted">{{ task.course }} · 截止 {{ formatMonthDay(task.deadline) }}</span>
                </li>
              </ul>
            </div>
            <div v-if="todayTasks.length" class="home-sub">
              <p class="home-sub__title small">待完成 {{ todayTasks.length }} 条</p>
              <ul class="home-list">
                <li v-for="task in todayTasks" :key="task.taskId" class="home-list__item">
                  <span class="home-list__title">{{ task.title }}</span>
                  <span class="small muted">{{ task.course }} · 截止 {{ formatMonthDay(task.deadline) }}</span>
                </li>
              </ul>
            </div>
          </template>
        </section>

        <section class="card home-board__col">
          <div class="home-board__head">
            <h2 class="section-title">最近笔记</h2>
            <RouterLink class="btn btn--sm btn--ghost" :to="{ name: 'note-list' }">查看全部</RouterLink>
          </div>
          <EmptyState
            v-if="!recentNotes.length"
            variant="empty"
            compact
            title="还没有笔记"
            desc="学到的知识点可以随手记下来。"
          >
            <RouterLink class="btn btn--sm btn--primary" :to="{ name: 'note-new' }">新建笔记</RouterLink>
          </EmptyState>
          <ul v-else class="home-list">
            <li v-for="note in recentNotes" :key="note.noteId" class="home-list__item">
              <RouterLink class="home-list__title" :to="{ name: 'note-edit', params: { id: note.noteId } }">
                {{ note.title }}
              </RouterLink>
              <MasteryTag :value="note.mastery" />
            </li>
          </ul>
        </section>

        <section class="card home-board__col">
          <div class="home-board__head">
            <h2 class="section-title">学习复盘</h2>
            <span class="small muted">未掌握</span>
          </div>
          <p v-if="!reviewNotes.length" class="small muted">暂时没有需要复盘的知识点。</p>
          <ul v-else class="home-list">
            <li v-for="note in reviewNotes" :key="note.noteId" class="home-list__item">
              <span class="home-list__title">
                {{ note.title }}
                <span class="small muted">
                  · {{ note.course }}<template v-if="note.knowledgePoint"> · {{ note.knowledgePoint }}</template>
                </span>
              </span>
              <RouterLink class="btn btn--sm btn--ghost" :to="reviewTaskLink(note)">加入复习任务</RouterLink>
            </li>
          </ul>
        </section>
      </div>

      <section class="card home-section study-bookmark">
        <div class="home-section__head">
          <h2 class="section-title">最近专注</h2>
          <RouterLink class="btn btn--sm btn--ghost" :to="{ name: 'focus' }">去专注</RouterLink>
        </div>
        <p v-if="!recentSessions.length" class="small muted">还没有专注记录。</p>
        <ul v-else class="home-list">
          <li v-for="session in recentSessions" :key="session.sessionId" class="home-list__item">
            <span class="home-list__title">{{ session.course || '独立专注' }}</span>
            <span class="small muted">
              {{ session.durationMinutes }} 分钟 · {{ formatHourMinute(session.endedAt) }}
            </span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.home-hero {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  margin-bottom: var(--sp-3);
  padding: clamp(var(--sp-2), 2.2vw, var(--sp-4));
}

.home-hero__text {
  flex: 0 0 38%;
  min-width: 0;
}

.home-hero__date {
  display: flex;
  align-items: center;
  gap: var(--sp-1);
  margin-bottom: var(--sp-2);
}

.home-hero__title {
  font-size: var(--fs-hero);
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: -0.02em;
  margin-bottom: var(--sp-3);
}

.home-hero__title span {
  display: block;
}

.home-hero__intro {
  margin-bottom: var(--sp-2);
}

.home-hero__meta {
  color: var(--c-text-muted);
}

.home-hero__meta p + p {
  margin-top: 4px;
}

.home-hero__meta strong {
  color: var(--c-text);
  font-weight: 500;
}

.home-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-3);
}

.home-hero__art {
  flex: 1 1 58%;
  min-width: 0;
}

.home-hero__art img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--r-card);
}

.home-board {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--sp-2);
  align-items: start;
  padding: var(--sp-2);
  margin-bottom: var(--sp-3);
  border-radius: var(--r-card);
  background: var(--c-green-soft);
}

.home-board__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-1);
  margin-bottom: var(--sp-2);
}

.home-board__col .home-list__item {
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.home-section {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin-bottom: var(--sp-3);
}

.home-section__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-1);
}

.home-sub__title {
  margin-bottom: 6px;
  color: var(--c-text-muted);
}

.home-list {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}

.home-list__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-1);
  padding-bottom: var(--sp-1);
  border-bottom: 1px solid var(--c-border);
}

.home-list__item:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.home-list__title {
  font-size: var(--fs-body);
  font-weight: 500;
}

.skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton-line {
  display: block;
  height: 14px;
  border-radius: var(--r-tag);
  background: linear-gradient(90deg, var(--c-border) 25%, var(--c-green-soft) 50%, var(--c-border) 75%);
  background-size: 200% 100%;
  animation: home-skeleton 1.2s ease-in-out infinite;
}

.skeleton-line--title {
  width: 38%;
  height: 18px;
}

.skeleton-line--meta {
  width: 62%;
}

@keyframes home-skeleton {
  0% {
    background-position: 200% 0;
  }

  100% {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-line {
    animation: none;
  }
}

@media (max-width: 1023px) {
  .home-board {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 767px) {
  .home-hero {
    flex-direction: column;
    align-items: stretch;
    gap: var(--sp-2);
    margin-bottom: var(--sp-2);
  }

  .home-hero__text,
  .home-hero__art {
    flex: 1 1 auto;
    width: 100%;
  }
}
</style>
