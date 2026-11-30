const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createApp(maxUnlockedLesson = 3) {
  const options = ['1', '2', '3', '4', '22', '23', '25', '26', '31']
    .map(value => ({ value }));
  const elements = {
    'lesson-select': { options, value: '1' },
    'admin-enable': {},
    'admin-disable': {}
  };
  const storage = new Map();
  const context = vm.createContext({
    LESSON_CONFIG: { maxUnlockedLesson, adminPin: '2026' },
    location: { pathname: '/kabbala-csoport/index.html' },
    document: { getElementById: id => elements[id] },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    },
    window: {
      addEventListener() {},
      lessonDB: {
        1: { quiz: { hu: ['first'] } },
        4: { quiz: { hu: ['locked quiz'] }, flashcards: { hu: ['locked card'] } }
      }
    },
    prompt: () => '2026',
    alert: message => { context.lastAlert = message; }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8'), context);
  vm.runInContext('updateLessonLabels = () => {}; updateView = () => {};', context);
  return { context, elements, storage };
}

test('locked lessons cannot be selected or supplied as current data', () => {
  const { context, elements } = createApp();
  vm.runInContext("switchLesson('4')", context);
  assert.equal(vm.runInContext('curLesson', context), '1');
  assert.equal(elements['lesson-select'].value, '1');
  for (const mode of ['quiz', 'flashcards']) {
    vm.runInContext(`curLesson = '4'; curMode = '${mode}'`, context);
    assert.equal(vm.runInContext('getCurrentData().length', context), 0);
  }
});

test('combined lessons stay locked until lesson 26', () => {
  const { context } = createApp(25);
  assert.equal(vm.runInContext("isLessonUnlocked('22')", context), false);
  assert.equal(vm.runInContext("isLessonUnlocked('25')", context), true);
  context.LESSON_CONFIG.maxUnlockedLesson = 26;
  assert.equal(vm.runInContext("isLessonUnlocked('22')", context), true);
  assert.equal(vm.runInContext("isLessonUnlocked('26')", context), true);
  assert.equal(vm.runInContext("isLessonUnlocked('31')", context), false);
});

test('preview requires the PIN and reset returns to an unlocked lesson', () => {
  const { context, storage } = createApp();
  context.prompt = () => 'wrong';
  vm.runInContext('enableAdminMode()', context);
  assert.equal(context.lastAlert, 'Hibás PIN-kód.');
  assert.equal(storage.size, 0);
  context.prompt = () => '2026';
  vm.runInContext("enableAdminMode(); switchLesson('4')", context);
  assert.equal(vm.runInContext('isAdminMode()', context), true);
  assert.equal(vm.runInContext('getCurrentData()[0]', context), 'locked quiz');
  vm.runInContext('disableAdminMode()', context);
  assert.equal(vm.runInContext('isAdminMode()', context), false);
  assert.equal(vm.runInContext('curLesson', context), '1');
  assert.equal(storage.size, 0);
});
