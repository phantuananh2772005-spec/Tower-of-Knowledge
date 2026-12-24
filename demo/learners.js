// Sample learners. They study through the same HTTP API as the web page: start a step, answer each
// question, submit. Their EXP, ranks and Boss damage are whatever the server gives them.
const SUBJECT = 'co-so-du-lieu';

function answerFor(question, correct) {
  const key = question.key.correct_answer;
  if (question.type === 'MULTIPLE_CHOICE') {
    const position = correct ? key : question.options.find(option => option.position !== key).position;
    return { selected_option_position: position };
  }
  if (!correct) return { response: { kind: 'TIMEOUT' } };
  if (question.type === 'FILL_BLANK') return { submitted_text: key };
  if (question.type === 'ORDERING') return { response: { kind: 'ORDERING', tokens: key } };
  return { response: { kind: 'MATCHING', pairs: key } };
}

class Learner {
  constructor(base, name, token) {
    Object.assign(this, { base, name, token, step: 1, damage: 0 });
  }

  async call(method, path, body) {
    const response = await fetch(this.base + '/api' + path, {
      method, headers: { Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body)
    });
    const result = await response.json();
    if (!result.success) throw new Error(`${this.name}: ${result.error?.message}`);
    return result.data;
  }

  async enroll() {
    await this.call('POST', `/courses/${SUBJECT}/enroll`, {});
    const course = await this.call('GET', `/courses/${SUBJECT}`);
    this.milestones = course.chapters.flatMap(chapter => chapter.milestones).filter(milestone => milestone.kind !== 'THEORY');
  }

  // Play one step. wrongEvery: every n-th answer is wrong. stopWhen(hit) ends early and leaves the step unfinished.
  async play(milestone, stepNo, { wrongEvery = 3, stopWhen = null } = {}) {
    const session = await this.call('POST', `/checkpoints/${milestone.id}/sessions`, { kind: 'STEP', step_no: stepNo });
    const path = `/checkpoints/${milestone.id}/sessions/${session.id}`;
    let attempt = session.attempts.length;
    for (const question of session.questions.slice(attempt)) {
      attempt += 1;
      const answer = await this.call('POST', path + '/answer', {
        position: question.position, attempt_no: attempt, seconds: 6, ...answerFor(question, attempt % wrongEvery !== 0)
      });
      this.damage += answer.boss_hit?.damage ?? 0;
      if (stopWhen?.(answer.boss_hit)) return this.call('POST', path + '/finish', { finish_kind: 'ABANDONED' });
    }
    return this.call('POST', path + '/finish', { finish_kind: 'SUBMITTED' });
  }

  // The next new step of the course: this is what earns EXP.
  async study() {
    const milestone = this.milestones[Math.floor((this.step - 1) / 4)];
    const result = await this.play(milestone, (this.step - 1) % 4 + 1);
    if (!result.xp_awarded) throw new Error(`${this.name} không nhận được EXP ở chặng ${this.step}.`);
    this.step += 1;
    return result;
  }
}

// Replaying finished steps gives no EXP but still hits the Boss, so its HP can be brought close to
// zero without changing the weekly ranks.
async function weakenBoss(learners, targetHp) {
  let hp = (await learners[0].call('GET', '/boss')).boss.hp;
  for (const learner of learners) {
    for (let round = 0; round < 6 && hp > targetHp && learner.damage < 290; round++) {
      await learner.play(learner.milestones[0], 1, {
        wrongEvery: 4, stopWhen: hit => { if (hit?.hp_left != null) hp = hit.hp_left; return hp <= targetHp; }
      });
    }
  }
  return hp;
}

module.exports = { Learner, weakenBoss };
