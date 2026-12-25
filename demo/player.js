// Drives the real web page the way a person does: moves a visible cursor and sends real mouse clicks.
// It never writes a result into the page. Which answer is right is read from the same answer key the
// page already received from the server.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

class Player {
  constructor(page, frame, { speed = 1, total = 0 } = {}) {
    Object.assign(this, { page, frame, speed, total, scene: 0 });
  }

  pause(ms) { return wait(ms / this.speed); }

  async say(title, text, ms = 2600) {
    this.scene += 1;
    console.log(`[${this.scene}/${this.total}] ${title}`);
    await this.page.evaluate((...args) => window.caption(...args), `Cảnh ${this.scene}/${this.total}`, title, text);
    await this.pause(ms);
  }

  async note(title, text, ms = 1500) {
    await this.page.evaluate((title, text) => window.caption(document.getElementById('count').textContent, title, text), title, text);
    await this.pause(ms);
  }

  async box(selector, timeout = 15000) {
    const handle = await this.frame.waitForSelector(selector, { visible: true, timeout });
    await handle.evaluate(element => element.scrollIntoView({ block: 'nearest' }));
    return handle;
  }

  async click(selector, after = 500) {
    const handle = await this.box(selector);
    const { x, y } = await handle.clickablePoint();
    await this.page.evaluate((x, y) => window.point(x, y), x, y);
    await wait(Math.max(120, 380 / this.speed));
    await this.page.evaluate((x, y) => window.ring(x, y), x, y);
    await this.page.mouse.click(x, y);
    await this.pause(after);
  }

  async open(url) {
    await this.page.evaluate(url => { document.getElementById('app').src = url; }, url);
    await wait(400);
    await this.frame.waitForFunction(() => document.readyState === 'complete');
  }

  text(selector) { return this.frame.$eval(selector, element => element.textContent.trim().replace(/\s+/g, ' ')); }

  // Answer the question on screen, rightly or wrongly, then press on.
  async answer(correct, pace) {
    await this.frame.waitForFunction(() => window.eval('currentQuizSession && !currentQuizSession.isCurrentQuestionChecked && !currentQuizSession.submitting'));
    const question = await this.frame.evaluate(() => {
      const { type, options, key } = window.eval('currentCourseQuestion()');
      return { type, options, key: key.correct_answer };
    });
    const tag = (value, attribute) => `#q-options-container button[data-${attribute}=${JSON.stringify(value)}]`;
    await this.pause(pace);
    if (question.type === 'MULTIPLE_CHOICE') {
      const position = correct ? question.key : question.options.find(option => option.position !== question.key).position;
      await this.click(tag(String(position), 'position'), 0);
    } else if (question.type === 'FILL_BLANK') {
      const word = correct ? question.key : question.options.find(option => option !== question.key);
      await this.click(tag(word, 'word'), 150);
    } else if (question.type === 'MATCHING') {
      for (const { left, right } of question.key) {
        await this.click(tag(left, 'item') + '[data-side="left"]', 0);
        await this.click(tag(right, 'item') + '[data-side="right"]', 250);
      }
    } else {
      const tokens = correct ? question.key : [...question.key].reverse();
      const used = [];
      for (const token of tokens) {
        const index = await this.frame.evaluate((token, used) => [...document.querySelectorAll('#sentence-token-bank button')]
          .findIndex((button, index) => button.dataset.token === token && !used.includes(index)), token, used);
        used.push(index);
        await this.click('#token_bank_' + index, 0);
      }
    }
    const checked = () => window.eval('currentQuizSession?.isCurrentQuestionChecked');
    if (!await this.frame.evaluate(checked)) {
      await wait(150);
      if (!await this.frame.evaluate(checked)) await this.click('#btn-next-step', 0);
    }
    await this.frame.waitForFunction(checked);
    // The server's reply (Boss damage, streak) arrives a moment after the instant grading.
    await this.frame.waitForFunction(() => !window.eval('currentQuizSession?.unsynced?.length'));
  }

  // A whole step. wrongAt: positions (from 0) answered wrongly.
  async playStep({ wrongAt = [], pace = 500, look = 1300, onAnswer = null } = {}) {
    await this.frame.waitForFunction(() => window.eval('currentQuizSession?.questions?.length'));
    const { total, start } = await this.frame.evaluate(() => window.eval('({ total: currentQuizSession.questions.length, start: currentQuizSession.qIndex })'));
    for (let index = start; index < total; index++) {
      await this.answer(!wrongAt.includes(index), pace);
      await this.pause(Math.max(look, 600 * this.speed)); // the page ignores a "next" click right after grading
      await onAnswer?.(index);
      await this.click('#btn-next-step', 150);
    }
    await this.box('#step-review-dialog[open]');
  }
}

module.exports = { Player, wait };
