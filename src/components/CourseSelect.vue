<script setup>
/**
 * 课程选择框 —— 内置白名单 + 用户自定义课程，末尾带「＋ 添加课程」入口。
 * 原生 select 的 option 里无法放真正的按钮，这里用特殊哨兵值选中后展开输入行，
 * 添加成功后自动选中新课程，既能满足「在下拉里添加」又不依赖弹窗。
 */
import { computed, nextTick, ref } from 'vue'

import { useCourseStore } from '@/stores/course'

const props = defineProps({
  modelValue: { type: String, default: '' },
  id: { type: String, default: '' },
  invalid: { type: Boolean, default: false },
  placeholder: { type: String, default: '请选择课程' },
})

const emit = defineEmits(['update:modelValue', 'change'])

const ADD_SENTINEL = '__add_course__'
const courseStore = useCourseStore()

const adding = ref(false)
const draftName = ref('')
const addError = ref('')
const addInput = ref(null)

const options = computed(() => courseStore.courseNames)

function onSelectChange(event) {
  const value = event.target.value
  if (value === ADD_SENTINEL) {
    adding.value = true
    addError.value = ''
    // 哨兵项只是入口，不该成为真正选中的值；复位到父组件传来的值
    event.target.value = props.modelValue
    nextTick(() => addInput.value?.focus())
    return
  }
  adding.value = false
  emit('update:modelValue', value)
  emit('change')
}

function confirmAdd() {
  const result = courseStore.addCourse(draftName.value)
  if (!result.ok) {
    addError.value = result.message
    return
  }
  adding.value = false
  draftName.value = ''
  addError.value = ''
  emit('update:modelValue', result.name)
  emit('change')
}

function cancelAdd() {
  adding.value = false
  draftName.value = ''
  addError.value = ''
}
</script>

<template>
  <div class="course-select">
    <select
      :id="id"
      :value="modelValue"
      class="select"
      :class="{ 'select--invalid': invalid }"
      @change="onSelectChange"
    >
      <option value="">{{ placeholder }}</option>
      <option v-for="name in options" :key="name" :value="name">{{ name }}</option>
      <option :value="ADD_SENTINEL">＋ 添加课程</option>
    </select>

    <div v-if="adding" class="course-select__add">
      <input
        ref="addInput"
        v-model="draftName"
        class="input course-select__input"
        type="text"
        maxlength="30"
        placeholder="输入新课程名称"
        @keydown.enter.prevent="confirmAdd"
        @keydown.esc.prevent="cancelAdd"
      />
      <button class="btn btn--sm btn--primary" type="button" @click="confirmAdd">添加</button>
      <button class="btn btn--sm btn--ghost" type="button" @click="cancelAdd">取消</button>
      <p v-if="addError" class="field__error">{{ addError }}</p>
    </div>
  </div>
</template>

<style scoped>
.course-select {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}

.course-select__add {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-1);
}

.course-select__input {
  flex: 1 1 160px;
  min-width: 0;
}

.course-select__add .field__error {
  flex: 1 1 100%;
  margin: 0;
}
</style>
