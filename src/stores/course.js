import { defineStore } from 'pinia'

import { COURSE_NAMES, knowledgePointsOf as baseKnowledgePointsOf } from '@/constants/courses'

/**
 * 自定义课程 store —— 内置白名单在 constants/courses.js，这里只存用户运行时新增的课程。
 * 任务、笔记等表单统一从这里取课程列表，保证新增课程在所有入口都可见。
 * persist: true 后由 stores/index.js 的插件写入 localStorage（key: zhike:course）。
 */
export const useCourseStore = defineStore('course', {
  state: () => ({
    customCourses: [],
  }),

  getters: {
    /** 内置 + 自定义的全部课程名，供下拉框使用 */
    courseNames: (state) => [...COURSE_NAMES, ...state.customCourses.map((item) => item.name)],

    /** 课程是否在白名单内（内置或自定义） */
    isKnownCourse:
      (state) =>
      (name) =>
        typeof name === 'string' &&
        (COURSE_NAMES.includes(name) || state.customCourses.some((item) => item.name === name)),

    /** 课程下的知识点：自定义课程默认没有预设知识点 */
    knowledgePointsOf:
      (state) =>
      (name) => {
        const custom = state.customCourses.find((item) => item.name === name)
        if (custom) return custom.knowledgePoints ?? []
        return baseKnowledgePointsOf(name)
      },
  },

  actions: {
    /**
     * 新增自定义课程
     * @param {string} rawName 课程名
     * @returns {{ ok: boolean, name?: string, message?: string }}
     */
    addCourse(rawName) {
      const name = String(rawName ?? '').trim()
      if (!name) return { ok: false, message: '请输入课程名称' }
      if (this.isKnownCourse(name)) return { ok: false, message: '课程已存在' }
      if (name.length > 30) return { ok: false, message: '课程名称不能超过 30 个字' }
      this.customCourses.push({ name, knowledgePoints: [] })
      return { ok: true, name }
    },

    /** 删除自定义课程（内置白名单不可删） */
    removeCourse(name) {
      const index = this.customCourses.findIndex((item) => item.name === name)
      if (index === -1) return false
      this.customCourses.splice(index, 1)
      return true
    },
  },

  persist: true,
})
