 true; return; }
    const p = world.player;
    if (!p.dead && dist2(this.x, this.y, p.x, p.centerY) < 34 * 34) {
      if (this.kind === 'energy') { p.energy = Math.min(p.maxEnergy, p.energy + 26); FX.text(p.x, p.y - 66, '+طاقة', '#7fe3ff', 10); }
      else { p.heal(16); }
      this.dead = true;
      AudioSys.play('sfx_switch', 0.55, 1.5);
      FX.ring(this.x, this.y, 4, 26, '#8ff0ff', 0.3, 2);
    }
  }
  draw() {
    const y = this.y + Math.sin(this.bob) * 2;
    drawGlow(this.kind === 'energy' ? GLOW.cyan : GLOW.red, this.x, y, 34, 0.65);
    ctx.fillStyle = this.kind === 'energy' ? '#bff4ff' : '#ff9aa5';
    ctx.beginPath();
    ctx.moveTo(this.x, y - 6); ctx.lineTo(this.x + 5, y); ctx.lineTo(this.x, y + 6); ctx.lineTo(this.x - 5, y);
    ctx.closePath(); ctx.fill();
  }
}

'use strict';

/* ============================================================
   Enemies + boss
   ============================================================ */

let ENT_ID = 1;

const ENEMY_DEFS = {
  skel: { hp: 44, speed: 62, dmg: 12, w: 30, h: 58, scale: 0.78, score: 55, name: 'هيكل',
          idle: 'en_skel_idle', walk: 'en_skel_walk', atk: 'en_skel_atk', death: 'en_skel_death', role: 'melee' },
  nb: { hp: 40, speed: 74, dmg: 14, w: 34, h: 60, scale: 0.76, score: 70, name: 'نايتبورن',
          idle: 'en_nb_idle', walk: 'en_nb_walk', atk: 'en_nb_atk', death: 'en_nb_death', role: 'charger' },
  arch: { hp: 34, speed: 52, dmg: 11, w: 28, h: 56, scale: 1.76, score: 75, name: 'آرتشر',
          idle: 'en_arch_idle', walk: 'en_arch_walk', atk: 'en_arch_atk', death: 'en_arch_death', role: 'ranged' },
  wiz: { hp: 46, speed: 44, dmg: 13, w: 30, h: 60, scale: 0.94, score: 85, name: 'ساحر',
          idle: 'en_wiz_idle', walk: 'en_wiz_walk', atk: 'en_wiz_atk', death: 'en_wiz_death', role: 'ranged' },
  demon: { hp: 96, speed: 40, dmg: 20, w: 44, h: 66, scale: 3.73, score: 120, name: 'شيطان',
          idle: 'en_demon_idle', walk: 'en_demon_walk', atk: 'en_demon_atk', death: 'en_demon_death', role: 'elite' },
  blood: { hp: 80, speed: 54, dmg: 18, w: 40, h: 62, scale: 4.59, score: 110, name: 'وحش الدم',
          idle: 'en_blood_idle', walk: 'en_blood_walk', atk: 'en_blood_atk', death: 'en_blood_death', role: 'charger' }
};

class Enemy {
  constructor(type, x, y) {
    const d = ENEMY_DEFS[type];
    this.id = ENT_ID++;
    this.type = type;
    this.hp = d.hp; this.maxHp = d.hp;
    this.speed = d.speed; this.dmg = d.dmg;
    this.w = d.w; this.h = d.h; this.scale = d.scale;
    this.aIdle = d.idle; this.aWalk = d.walk; this.aAtk = d.atk; this.aDeath = d.death;
    this.curAnim = d.walk; this.anim = d.walk;
    this.score = d.score; this.name = d.name;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.facing = -1; this.onGround = type !== 'ghost';
    this.state = 'spawn'; this.t = 0;
    this.animT = 0; this.frame = 0;
    this.hitFlash = 0; this.dead = false; this.deathT = 0;
    this.kbVx = 0; this.attackDone = false;
    this.castT = rand(1.0, 2.2);
    this.floatPhase = rand(0, 6.28);
    this.didHit = false;
    this.telegraph = 0;
    this.sized = false;
  }

  normalizeSize() {
    if (this.sized) return;
    const a = ASSETS[this.aIdle] || ASSETS[this.aWalk];
    if (!a || !a.ch) return;
    this.sized = true;
    const heroH = 62;
    const target = this.type === 'demon' || this.type === 'blood' ? heroH * 0.85 : heroH * 0.78;
    const cur = a.ch * this.scale;
    if (cur > 4) {
      const k = target / cur;
      this.scale *= k; this.h *= k; this.w *= k;
    }
  }

  get box() {
    if (this.role === 'ranged') return { x: this.x - this.w / 2, y: this.y - this.h * 0.9, w: this.w, h: this.h * 0.9 };
    return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h };
  }
  get centerY() { return this.y - this.h * 0.55; }

  update(dt, world) {
    this.normalizeSize();
    if (this.dead) { this.deathT += dt; return; }
    this.t += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
    this.telegraph = Math.max(0, this.telegraph - dt);
    const p = world.player;
    const dx = p.x - this.x, dy = (p.centerY) - this.centerY;
    const adx = Math.abs(dx);

    if (this.state === 'hurt') {
      this.vx = this.kbVx;
      this.kbVx *= Math.pow(0.02, dt);
      if (this.t > 0.22) { this.setState(this.type === 'ghost' ? 'float' : 'walk'); }
    } else if (this.role === 'melee') {
      this.aiSkel(dt, world, p, dx, adx);
    } else if (this.role === 'charger') {
      this.aiGato(dt, world, p, dx, adx);
    } else if (this.role === 'ranged') {
      this.aiGhost(dt, world, p, dx, adx);
    } else {
      this.aiGhoul(dt, world, p, dx, adx);
    }

    // physics
    if (this.role !== 'ranged') {
      this.vy += GRAV * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.y >= world.groundY) { this.y = world.groundY; this.vy = 0; this.onGround = true; }
      this.x = clamp(this.x, 20, world.width - 20);
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.x = clamp(this.x, 20, world.width - 20);
    }

    // animation
    const attacking = (this.state === 'windup' || this.state === 'attack' || this.state === 'cast');
    const moving = Math.abs(this.vx) > 4;
    this.curAnim = attacking ? this.aAtk : (moving ? this.aWalk : this.aIdle);
    const a = ASSETS[this.curAnim];
    if (a) {
      this.animT += dt * (a.fps || 8) * (this.state === 'charge' ? 1.6 : 1);
      this.frame = attacking ? clamp(Math.floor(this.animT), 0, a.n - 1) : Math.floor(this.animT) % a.n;
    }
  }

  setState(s) {
    this.state = s; this.t = 0; this.attackDone = false; this.didHit = false;
    if (s === 'windup' || s === 'attack' || s === 'cast') this.animT = 0;
  }

  aiSkel(dt, world, p, dx, adx) {
    switch (this.state) {
      case 'spawn':
        this.vx = 0;
        if (this.t > 0.72) this.setState('walk');
        break;
      case 'walk':
        this.facing = sign(dx) || this.facing;
        this.vx = adx > 42 ? this.facing * this.speed : 0;
        if (adx < 54 && Math.abs(p.y - this.y) < 56 && !p.dead) this.setState('windup');
        break;
      case 'windup':
        this.vx = 0; this.telegraph = 1;
        if (this.t > 0.44) { this.setState('attack'); AudioSys.play('sfx_attack', 0.4, 0.8); }
        break;
      case 'attack': {
        this.vx = 0;
        if (!this.attackDone && this.t > 0.06) {
          this.attackDone = true;
          const b = { x: this.x + (this.facing > 0 ? 4 : -50), y: this.y - 46, w: 46, h: 42 };
          if (!p.dead && aabb(b, p.box)) p.takeDamage(this.dmg, this.x, world);
          FX.slash(this.x + this.facing * 18, this.y - 26, this.facing, 26, 0.2, '#ff8a7a', 0.14);
        }
        if (this.t > 0.3) this.setState('recover');
        break;
      }
      case 'recover':
        this.vx = 0;
        if (this.t > 0.45) this.setState('walk');
        break;
      default:
        this.setState('walk');
    }
  }

  aiGato(dt, world, p, dx, adx) {
    switch (this.state) {
      case 'spawn':
        this.vx = 0;
        if (this.t > 0.35) this.setState('stalk');
        break;
      case 'stalk':
        this.facing = sign(dx) || this.facing;
        this.vx = adx > 60 ? this.facing * this.speed : 0;
        if (this.t > 1.35) this.setState('crouch');
        break;
      case 'crouch':
        this.vx = 0; this.telegraph = 1;
        this.facing = sign(dx) || this.facing;
        if (this.t > 0.3) {
          this.setState('charge');
          this.chargeDir = this.facing;
          AudioSys.play('sfx_attack', 0.35, 1.4);
        }
        break;
      case 'charge':
        this.vx = this.chargeDir * 340;
        if (!this.didHit && !p.dead && aabb(this.box, p.box)) {
          if (p.takeDamage(this.dmg, this.x, world)) this.didHit = true;
        }
        if (this.t > 0.42 || this.x <= 22 || this.x >= world.width - 22) {
          this.vx = 0;
          this.setState('rest');
          FX.dust(this.x, this.y, 6);
        }
        break;
      case 'rest':
        this.vx *= Math.pow(0.01, dt);
        if (this.t > 0.6) this.setState('stalk');
        break;
      default:
        this.setState('stalk');
    }
  }

  aiGhost(dt, world, p, dx, adx) {
    const targetY = world.groundY + Math.sin(this.floatPhase + this.t * 1.6) * 2;
    const side = sign(this.x - p.x) || 1;
    let tx = p.x + side * 150;
    tx = clamp(tx, 30, world.width - 30);
    if (this.state === 'spawn') {
      this.vx = 0; this.vy = 0;
      if (this.t > 0.4) this.setState('walk');
      return;
    }
    if (this.state === 'cast') {
      this.vx *= 0.9; this.vy *= 0.9;
      this.telegraph = 1;
      if (this.t > 0.42) {
        const a = Math.atan2(p.centerY - this.centerY, p.x - this.x);
        world.projectiles.push(new Projectile({
          x: this.x, y: this.centerY, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200,
          r: 10, dmg: this.dmg, anim: 'fx_bolt', scale: 0.85, glow: GLOW.violet, homing: 0.8, max: 4
        }));
        AudioSys.play('sfx_attack', 0.35, 1.3);
        this.setState('walk');
        this.castT = rand(1.9, 2.9);
      }
      return;
    }
    // float
    this.facing = sign(dx) || this.facing;
    this.vx = (tx - this.x) * 0.9;
    this.vy = (targetY - this.y) * 1.6;
    this.vx = clamp(this.vx, -90, 90);
    this.vy = clamp(this.vy, -90, 90);
    this.castT -= dt;
    if (this.castT <= 0 && adx < 320) this.setState('cast');
  }

  aiGhoul(dt, world, p, dx, adx) {
    switch (this.state) {
      case 'spawn':
        this.vx = 0;
        if (this.t > 0.5) this.setState('walk');
        break;
      case 'walk':
        this.facing = sign(dx) || this.facing;
        this.vx = adx > 50 ? this.facing * this.speed : 0;
        if (Math.random() < 0.35) {
          FX.burst(this.x + rand(-10, 10), this.y - rand(4, 40), 1, { color: '#ff9a3c', spdMin: 10, spdMax: 40, size: 2, lifeMax: 0.4, grav: -60, up: 30 });
        }
        if (adx < 62 && !p.dead) this.setState('windup');
        break;
      case 'windup':
        this.vx = 0; this.telegraph = 1;
        if (this.t > 0.5) { this.setState('attack'); AudioSys.play('sfx_attack', 0.5, 0.7); }
        break;
      case 'attack': {
        this.vx = this.facing * 60;
        if (!this.attackDone && this.t > 0.08) {
          this.attackDone = true;
          const b = { x: this.x + (this.facing > 0 ? 4 : -66), y: this.y - 54, w: 62, h: 50 };
          if (!p.dead && aabb(b, p.box)) p.takeDamage(this.dmg, this.x, world);
          FX.slash(this.x + this.facing * 24, this.y - 30, this.facing, 34, 0.15, '#ffab5c', 0.16);
        }
        if (this.t > 0.34) this.setState('recover');
        break;
      }
      case 'recover':
        this.vx = 0;
        if (this.t > 0.55) this.setState('walk');
        break;
      default:
        this.setState('walk');
    }
  }

  takeDamage(dmg, dirX, kb, player, world) {
    if (this.dead) return;
    this.hp -= dmg;
    this.hitFlash = 1;
    this.kbVx = dirX * kb * (this.type === 'ghost' ? 0.5 : 1);
    if (this.type !== 'ghost') { this.vy = Math.min(this.vy, -90); this.vx = this.kbVx; }
    this.setState('hurt');
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.deathT = 0; world.onEnemyDeath(this); }
  }

  draw() {
    if (this.dead) return;
    const flash = this.hitFlash;
    let alpha = 1;
    if (this.state === 'spawn' && this.type !== 'skel') alpha = clamp(this.t * 2.4, 0, 1);
    const rim = this.telegraph > 0 ? 3.2 : 1.15;
    // ground shadow
    if (this.role !== 'ranged') {
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(this.x, this.y, this.w * 0.55, 4, 0, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      drawGlow(GLOW.violet, this.x, this.centerY, 70, 0.28);
    }
    drawAnim(this.curAnim || this.anim, this.frame, this.x, this.y, this.facing, this.scale, rim, flash, alpha);
    // lift enemies off the dark background
    ctx.globalCompositeOperation = 'lighter';
    drawAnim(this.curAnim || this.anim, this.frame, this.x, this.y, this.facing, this.scale, 0, 0, 0.22 * alpha);
    ctx.globalCompositeOperation = 'source-over';
    if (flash > 0.02) {
      drawAnim(this.curAnim || this.anim, this.frame, this.x, this.y, this.facing, this.scale, 0, 0, Math.min(1, flash) * 0.85, '#ff2233');
    }
    // health bar
    if (this.hp < this.maxHp) {
      const w = 30, h = 3;
      const bx = this.x - w / 2, by = this.y - this.h * (this.role === 'ranged' ? 1.02 : 1.12) - 8;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
      ctx.fillStyle = '#3a1220'; ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = (this.role === 'elite') ? '#ff9a3c' : '#ff5566';
      ctx.fillRect(bx, by, w * (this.hp / this.maxHp), h);
    }
  }
}

/* ============================================================
   BOSS — variants: warden / ghoul / beast / wraith
   ============================================================ */
const BOSS_VARS = {
  warden: { anim: 'angel_idle', atk: 'angel_attack', scale: 1.9, hp: 720, weights: [['slamWind', 0.40], ['volley', 0.35], ['swoop', 0.25]] },
  ghoul: { anim: 'ghoul_walk', atk: 'ghoul_walk', scale: 3.1, hp: 820, weights: [['slamWind', 0.34], ['storm', 0.33], ['swoop', 0.33]] },
  beast: { anim: 'gato_run', atk: 'gato_run', scale: 2.4, hp: 780, weights: [['swoop', 0.50], ['slamWind', 0.30], ['volley', 0.20]] },
  wraith: { anim: 'ghost_float', atk: 'ghost_float', scale: 2.6, hp: 760, weights: [['volley', 0.40], ['storm', 0.35], ['swoop', 0.25]] }
};
class Boss {
  constructor(x, groundY, variant) {
    this.id = ENT_ID++;
    this.variant = variant || 'warden';
    const V = BOSS_VARS[this.variant] || BOSS_VARS.warden;
    this.sprite = V.anim; this.atkSprite = V.atk; this.weights = V.weights;
    this.sf = V.scale / 1.9;
    this.x = x; this.y = groundY - 200; this.vx = 0; this.vy = 0;
    this.maxHp = V.hp; this.hp = V.hp;
    this.w = 120; this.h = 170;
    this.scale = V.scale;
    this.anim = 'angel_idle'; this.frame = 0; this.animT = 0;
    this.facing = -1;
    this.state = 'intro'; this.t = 0;
    this.hitFlash = 0; this.dead = false; this.deathT = 0;
    this.phase = 1; this.invuln = 0;
    this.attackCd = 1.6; this.telegraph = 0;
    this.slamY = groundY; this.targetX = x;
    this.contactCd = 0;
    this.name = 'الحارس الساقط';
    this.isBoss = true;
    this.summoned = false;
    this.anim2 = 0;
  }

  get box() { const f = this.sf || 1; return { x: this.x - 58 * f, y: this.y - 122 * f, w: 116 * f, h: 212 * f }; }
  get centerY() { return this.y; }

  setState(s) { this.state = s; this.t = 0; this.didHit = false; }

  update(dt, world) {
    if (this.dead) { this.deathT += dt; return; }
    this.t += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    this.invuln = Math.max(0, this.invuln - dt);
    this.contactCd = Math.max(0, this.contactCd - dt);
    this.telegraph = Math.max(0, this.telegraph - dt);
    const p = world.player;
    const dx = p.x - this.x;
    if (this.state !== 'dying' && this.state !== 'transition') this.facing = sign(dx) || this.facing;

    // contact damage
    if ((this.state === 'swoop' || this.state === 'slamDrop') && this.contactCd <= 0 && !p.dead && aabb(this.box, p.box)) {
      if (p.takeDamage(12, this.x, world)) this.contactCd = 1.1;
    }

    switch (this.state) {
      case 'intro':
        this.y = lerp(this.y, this.slamY - 140, Math.min(1, dt * 3));
        if (this.t > 1.5) { this.setState('hover'); this.attackCd = 1.1; }
        break;
      case 'hover': {
        // drift toward a comfortable distance
        const want = p.x - this.facing * 120;
        this.x = lerp(this.x, clamp(want, 90, world.width - 90), Math.min(1, dt * 1.6));
        this.y = lerp(this.y, this.slamY - 105 + Math.sin(this.t * 2) * 10, Math.min(1, dt * 4));
        this.attackCd -= dt;
        if (this.attackCd <= 0) this.chooseAttack(world, p);
        break;
      }
      case 'slamWind':
        this.telegraph = 1;
        this.y = lerp(this.y, this.slamY - 175, Math.min(1, dt * 5));
        this.x = lerp(this.x, p.x, Math.min(1, dt * 1.2));
        if (this.t > (this.phase === 2 ? 0.42 : 0.6)) { this.setState('slamDrop'); AudioSys.play('sfx_attack', 0.9, 0.6); }
        break;
      case 'slamDrop':
        this.vy = 1900;
        this.y += this.vy * dt;
        if (this.y >= this.slamY - 100) {
          this.y = this.slamY - 100;
          world.shake(16);
          AudioSys.play('sfx_kill', 0.9, 0.55);
          FX.ring(this.x, this.slamY, 10, 190, '#ffd08a', 0.5, 6);
          FX.dust(this.x, this.slamY, 26);
          world.hazards.push(new Shockwave(this.x, this.slamY, 1, 14));
          world.hazards.push(new Shockwave(this.x, this.slamY, -1, 14));
          if (this.phase === 2) {
            world.projectiles.push(new Projectile({ x: this.x, y: this.slamY - 40, vx: -240, vy: -120, r: 11, dmg: 11, anim: 'fx_fireball', glow: GLOW.orange }));
            world.projectiles.push(new Projectile({ x: this.x, y: this.slamY - 40, vx: 240, vy: -120, r: 11, dmg: 11, anim: 'fx_fireball', glow: GLOW.orange }));
          }
          this.setState('recover');
        }
        break;
      case 'volley': {
        this.telegraph = 1;
        this.y = lerp(this.y, this.slamY - 130, Math.min(1, dt * 4));
        if (this.t > 0.55 && !this.didHit) {
          this.didHit = true;
          const n = this.phase === 2 ? 5 : 3;
          const base = Math.atan2(p.centerY - this.y, p.x - this.x);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.19;
            world.projectiles.push(new Projectile({
              x: this.x + Math.cos(a) * 30, y: this.y + Math.sin(a) * 30,
              vx: Math.cos(a) * 265, vy: Math.sin(a) * 265,
              r: 12, dmg: 11, anim: 'fx_fireball', glow: GLOW.orange, max: 5
            }));
          }
          AudioSys.play('sfx_attack', 0.7, 0.85);
          cam.addShake(4);
        }
        if (this.t > 0.95) this.setState('recover');
        break;
      }
      case 'swoop':
        this.telegraph = 1;
        if (this.t < 0.4) { this.x = lerp(this.x, this.x - this.facing * 40, Math.min(1, dt * 4)); }
        else {
          this.vx = this.facing * 620;
          this.x += this.vx * dt;
          if (Math.random() < 0.6) FX.burst(this.x, this.y, 1, { color: '#ffd08a', spdMin: 20, spdMax: 60, size: 2, lifeMax: 0.3, grav: 0 });
          if (this.x < 60 || this.x > world.width - 60 || this.t > 1.3) { this.setState('recover'); this.vx = 0; }
        }
        break;
      case 'storm': {
        this.telegraph = 1;
        this.y = lerp(this.y, this.slamY - 150, Math.min(1, dt * 3));
        if (!this.didHit) {
          this.didHit = true;
          for (let i = 0; i < 5; i++) {
            const tx = clamp(p.x + rand(-220, 220), 60, world.width - 60);
            world.markers.push({ x: tx, y: world.groundY, t: 0, delay: 0.45 + i * 0.16, done: false });
          }
          AudioSys.play('sfx_rise', 0.7, 0.8);
        }
        if (this.t > 1.7) this.setState('recover');
        break;
      }
      case 'summon':
        this.telegraph = 1;
        this.y = lerp(this.y, this.slamY - 160, Math.min(1, dt * 3));
        if (this.t > 0.5 && !this.didHit) {
          this.didHit = true;
          for (let i = 0; i < 2; i++) {
            const ex = clamp(this.x + (i === 0 ? -90 : 90), 40, world.width - 40);
            const e = new Enemy('ghost', ex, world.groundY - 110);
            e.state = 'spawn'; e.t = 0;
            world.enemies.push(e);
            FX.ring(ex, world.groundY - 90, 6, 50, '#c9a4ff', 0.4, 3);
          }
          AudioSys.play('sfx_rise', 0.8, 0.9);
        }
        if (this.t > 1.0) this.setState('recover');
        break;
      case 'recover':
        this.y = lerp(this.y, this.slamY - 105, Math.min(1, dt * 4));
        if (this.t > (this.phase === 2 ? 0.45 : 0.75)) {
          this.setState('hover');
          this.attackCd = this.phase === 2 ? rand(0.5, 1.0) : rand(0.9, 1.5);
        }
        break;
      case 'transition':
        this.invuln = 1;
        this.y = lerp(this.y, this.slamY - 140, Math.min(1, dt * 2));
        if (this.t > 1.6) { this.setState('hover'); this.attackCd = 0.5; }
        break;
      case 'dying':
        this.y += 40 * dt;
        if (Math.random() < 0.7) FX.burst(this.x + rand(-50, 50), this.y + rand(-60, 40), 2, { color: '#ffd08a', spdMin: 20, spdMax: 140, size: 3, lifeMax: 0.7, grav: -20, up: 40 });
        break;
    }

    // animation
    if (this.state === 'volley' || this.state === 'storm' || this.state === 'summon') {
      this.anim = this.atkSprite;
      const a = ASSETS[this.atkSprite];
      this.animT += dt * a.fps;
      this.frame = Math.min(a.n - 1, Math.floor(this.animT) % a.n);
      if (this.t < 0.1) this.animT = 0;
    } else {
      this.anim = this.sprite;
      const ia = ASSETS[this.sprite];
      this.animT += dt * ia.fps;
      this.frame = Math.floor(this.animT) % ia.n;
    }
    this.y = clamp(this.y, 70, this.slamY - 70);
  }

  chooseAttack(world, p) {
    let r = Math.random();
    if (this.phase === 2 && !this.summoned && this.hp < this.maxHp * 0.42) {
      this.summoned = true;
      this.setState('summon');
      return;
    }
    const w = this.weights || BOSS_VARS.warden.weights;
    if (this.phase === 2) {
      r = r * 0.55;
      if (r < 0.22) { this.setState('storm'); return; }
      r += 0.22;
    }
    let acc = 0;
    for (const pair of w) {
      acc += pair[1];
      if (r <= acc) { this.setState(pair[0]); return; }
    }
    this.setState('slamWind');
  }

  takeDamage(dmg, dirX, kb, player, world) {
    if (this.dead || this.invuln > 0 || this.state === 'transition') return;
    this.hp -= dmg;
    this.hitFlash = 1;
    if (this.hp <= this.maxHp * 0.5 && this.phase === 1) {
      this.phase = 2;
      this.hp = Math.max(this.hp, this.maxHp * 0.5);
      this.setState('transition');
      world.shake(20);
      AudioSys.play('sfx_rise', 1, 0.7);
      FX.ring(this.x, this.y, 10, 175, '#ffd08a', 0.6, 6);
      FX.text(this.x, this.y - 120, 'المرحلة الثانية', '#ffd08a', 16);
      return;
    }
    if (this.hp <= 0) {
      this.hp = 0; this.dead = true; this.setState('dying');
      world.onBossDeath(this);
    }
  }

  draw() {
    if (this.dead && this.deathT > 2.2) return;
    const alpha = this.dead ? clamp(1 - this.deathT / 2.2, 0, 1) : 1;
    const glowCol = this.phase === 2 ? GLOW.red : GLOW.gold;
    drawGlow(glowCol, this.x, this.y, this.phase === 2 ? 210 : 165, (0.24 + Math.sin(performance.now() / 260) * 0.05) * alpha);
    if (this.telegraph > 0) drawGlow(GLOW.red, this.x, this.y, 220, 0.18 * this.telegraph);
    const rim = this.phase === 2 ? 2.2 : 1.2;
    drawAnim(this.anim, this.frame, this.x, this.y + 90 * (this.sf || 1), this.facing, this.scale, rim, this.hitFlash, alpha);
    if (this.hitFlash > 0.02) {
      drawAnim(this.anim, this.frame, this.x, this.y + 90 * (this.sf || 1), this.facing, this.scale, 0, 0, Math.min(1, this.hitFlash) * 0.8, '#ff2233');
    }
  }
}

'use strict';

/* ============================================================
   World: arenas, backgrounds, waves, hazards
   ============================================================ */

const ARENA_DEFS = [
  {
    name: 'المقبرة المنسية', sub: 'THE FORGOTTEN GRAVEYARD',
    layers: [
      { img: 'bg_grave_sky', p: 0.06, scale: 1, stretch: true },
      { img: 'bg_grave_far', p: 0.18, scale: 1.55, bottom: 26 },
      { img: 'bg_grave_mid', p: 0.42, scale: 1.7, bottom: 6 }
    ],
    props: [
      { img: 'prop_tree_1', x: 140, y: 300, s: 1.0 }, { img: 'prop_statue', x: 430, y: 300, s: 1.0 },
      { img: 'prop_tree_2', x: 700, y: 300, s: 1.1 }, { img: 'prop_stone_2', x: 880, y: 300, s: 1.0 },
      { img: 'prop_tree_3', x: 1080, y: 300, s: 1.0 }, { img: 'prop_bush_large', x: 300, y: 300, s: 1.0 },
      { img: 'prop_stone_1', x: 600, y: 300, s: 1.0 }, { img: 'prop_bush_small', x: 1240, y: 300, s: 1.0 },
      { img: 'prop_stone_3', x: 990, y: 300, s: 1.0 }, { img: 'prop_tree_1', x: 1320, y: 300, s: 0.9 }
    ]
  },
  {
    name: 'الكنيسة المحروقة', sub: 'THE BURNT CHAPEL',
    layers: [
      { img: 'bg_church_0', p: 0.08, scale: 1.55, bottom: 10 },
      { img: 'bg_church_1', p: 0.22, scale: 1.7, bottom: 4 },
      { img: 'bg_church_2', p: 0.45, scale: 1.85, bottom: 0 }
    ],
    props: [
      { img: 'prop_column', x: 180, y: 300, s: 1.15 }, { img: 'prop_column', x: 520, y: 300, s: 1.15 },
      { img: 'prop_lamp', x: 340, y: 300, s: 1.0 }, { img: 'prop_column', x: 860, y: 300, s: 1.15 },
      { img: 'prop_lamp', x: 1120, y: 300, s: 1.0 }, { img: 'prop_column', x: 1300, y: 300, s: 1.15 }
    ]
  },
  {
    name: 'المدينة الميتة', sub: 'THE DEAD TOWN',
    layers: [
      { img: 'bg_town_sky', p: 0.05, scale: 1, stretch: true },
      { img: 'bg_town_mid', p: 0.24, scale: 1.5, bottom: 12 },
      { img: 'bg_grave_mid', p: 0.48, scale: 1.75, bottom: 2 }
    ],
    props: [
      { img: 'prop_lamp', x: 150, y: 300, s: 1.1 }, { img: 'prop_well', x: 420, y: 300, s: 1.1 },
      { img: 'prop_lamp', x: 700, y: 300, s: 1.1 }, { img: 'prop_well', x: 980, y: 300, s: 1.1 },
      { img: 'prop_lamp', x: 1240, y: 300, s: 1.1 }, { img: 'prop_bush_large', x: 600, y: 300, s: 1.0 }
    ]
  },
  {
    name: 'الهاوية', sub: 'THE ABYSS',
    layers: [
      { img: 'bg_grave_sky', p: 0.05, scale: 1, stretch: true },
      { img: 'bg_church_1', p: 0.2, scale: 1.8, bottom: 8 },
      { img: 'bg_church_2', p: 0.5, scale: 2.0, bottom: 0 }
    ],
    props: [
      { img: 'prop_tree_3', x: 200, y: 300, s: 1.2 }, { img: 'prop_column', x: 480, y: 300, s: 1.2 },
      { img: 'prop_tree_1', x: 760, y: 300, s: 1.2 }, { img: 'prop_column', x: 1040, y: 300, s: 1.2 },
      { img: 'prop_stone_3', x: 1300, y: 300, s: 1.1 }
    ]
  }
];

const STAGE_MIX = [
  [['skel', 3], ['blood', 1]],
  [['skel', 2], ['wiz', 1], ['nb', 1]],
  [['arch', 2], ['nb', 2], ['skel', 1]],
  [['demon', 1], ['nb', 2], ['wiz', 1], ['arch', 1]]
];

function makeWaves(stage) {
  const t = Math.min(stage, 3);
  const mix = STAGE_MIX[t];
  const waves = [];
  for (let w = 0; w < 3; w++) {
    const wave = [];
    for (const pair of mix) {
      const n = Math.max(1, pair[1] + (w === 2 ? 1 : 0) + (w === 1 && pair[1] > 1 ? 1 : 0));
      wave.push({ t: pair[0], n: n });
    }
    waves.push(wave);
  }
  return waves;
}

const ARENAS = ARENA_DEFS.map((d, i) => Object.assign({}, d, {
  width: 1400, groundY: 300, waves: makeWaves(i), boss: true, music: 'music_ambient'
}));

class World {
  constructor() {
    this.arenaIndex = 0;
    this.arena = ARENAS[0];
    this.width = this.arena.width;
    this.groundY = this.arena.groundY;
    this.player = null;
    this.enemies = [];
    this.projectiles = [];
    this.hazards = [];
    this.pickups = [];
    this.deaths = [];
    this.markers = [];
    this.boss = null;
    this.score = 0; this.kills = 0; this.bestCombo = 0;
    this.waveIndex = 0; this.waveState = 'idle'; this.spawnQueue = []; this.spawnTimer = 0; this.waveTimer = 0;
    this.portal = null;
    this.banner = null;
    this.bannerT = 0;
    this.time = 0;
    this.finished = false;
    this.tutorial = 6;
  }

  reset(arenaIndex, waveIndex, player) {
    this.arenaIndex = arenaIndex;
    this.stageIndex = arenaIndex;
    this.coinsEarned = 0;
    this.arena = ARENAS[arenaIndex];
    this.width = this.arena.width;
    this.groundY = this.arena.groundY;
    this.player = player;
    this.enemies.length = 0; this.projectiles.length = 0; this.hazards.length = 0;
    this.pickups.length = 0; this.deaths.length = 0; this.markers.length = 0;
    this.boss = null; this.portal = null;
    this.waveIndex = waveIndex || 0;
    this.score = this.score || 0;
    this.finished = false;
    this.banner = this.arena.name; this.bannerT = 2.6;
    this.tutorial = 8;
    AudioSys.playMusic(this.arena.music);
    this.startWave(this.waveIndex);
    cam.snap(player.x, this.width);
  }

  shake(a) { cam.addShake(a); }

  showBanner(txt, sub, dur) {
    this.banner = txt; this.bannerSub = sub || ''; this.bannerT = dur || 2.2;
  }

  startWave(i) {
    const w = this.arena.waves[i];
    if (!w) { this.onArenaCleared(); return; }
    this.waveIndex = i;
    this.spawnQueue = [];
    for (const g of w) for (let k = 0; k < g.n; k++) this.spawnQueue.push(g.t);
    // shuffle
    for (let k = this.spawnQueue.length - 1; k > 0; k--) {
      const j = randInt(0, k);
      const tmp = this.spawnQueue[k]; this.spawnQueue[k] = this.spawnQueue[j]; this.spawnQueue[j] = tmp;
    }
    this.waveState = 'spawning';
    this.spawnTimer = 0.4;
    this.showBanner('الموجة ' + (i + 1), this.arena.sub, 1.9);
  }

  spawnOne(type) {
    const p = this.player;
    let x = p.x + (Math.random() < 0.5 ? -1 : 1) * rand(320, 460);
    x = clamp(x, 40, this.width - 40);
    const y = this.groundY;
    const e = new Enemy(type, x, y);
    this.enemies.push(e);
    AudioSys.play('sfx_rise', 0.35, rand(0.9, 1.2)); FX.dust(x, this.groundY, 7);
  }

  onEnemyDeath(e) {
    this.kills++;
    this.coinsEarned = (this.coinsEarned || 0) + (e.type === 'ghoul' ? 6 : 3);
    this.score += e.score;
    this.bestCombo = Math.max(this.bestCombo, this.player.comboHits);
    this.deaths.push({ x: e.x, y: e.y, t: 0, anim: e.aDeath || 'fx_death', scale: e.scale || 1 });
    FX.burst(e.x, e.y - e.h * 0.5, 18, { color: e.type === 'ghost' ? '#c9a4ff' : '#ff8a7a', spdMin: 40, spdMax: 200, size: 2, lifeMax: 0.6 });
    AudioSys.play('sfx_kill', 0.7, rand(0.9, 1.1));
    cam.addShake(3);
    this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 9);
    if (Math.random() < 0.34) this.pickups.push(new Pickup(e.x, e.y - 20, 'energy'));
    else if (Math.random() < 0.12) this.pickups.push(new Pickup(e.x, e.y - 20, 'heal'));
  }

  onBossDeath(b) {
    this.kills++;
    this.coinsEarned = (this.coinsEarned || 0) + 150;
    this.score += 1500;
    this.deaths.push({ x: b.x, y: b.y + 70, t: 0 });
    this.shake(20);
    AudioSys.play('sfx_kill', 1, 0.6);
    this.finished = true;
  }

  onArenaCleared() {
    this.waveState = 'cleared';
    if (this.arena.boss) {
      this.waveTimer = 2.2;
    } else {
      this.portal = { x: this.width - 60, y: this.groundY, t: 0 };
      this.showBanner('الطريق مفتوح', 'اتقدم لليمين', 3);
      AudioSys.play('sfx_switch', 0.6, 0.9);
    }
  }

  spawnBoss() {
    const st = STAGES[this.stageIndex] || STAGES[0];
    this.boss = new Boss(this.width * 0.5, this.groundY, st.bossVar);
    this.boss.name = st.boss;
    this.enemies.push(this.boss);
    this.showBanner(this.boss.name, 'BOSS', 2.6);
    AudioSys.playMusic('music_boss');
    AudioSys.play('sfx_rise', 1, 0.6);
    this.shake(12);
  }

  shadowStorm(p) {
    const R = 165;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.centerY - p.centerY);
      if (d < R + 30) {
        e.takeDamage(30, sign(e.x - p.x) || 1, 320, p, this);
        FX.text(e.x, e.y - e.h - 10, '30', '#8ff0ff', 13);
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      FX.burst(p.x + Math.cos(a) * 60, p.centerY + Math.sin(a) * 60, 3, {
        color: '#8ff0ff', angle: a, spdMin: 120, spdMax: 320, size: 2, lifeMax: 0.5, grav: 0
      });
    }
  }

  update(dt) {
    this.time += dt;
    if (this.tutorial > 0) this.tutorial -= dt;
    if (this.bannerT > 0) this.bannerT -= dt;

    // waves
    if (this.waveState === 'spawning') {
      this.spawnTimer -= dt;
      const alive = this.enemies.filter(e => !e.dead).length;
      if (this.spawnTimer <= 0 && this.spawnQueue.length && alive < 7) {
        this.spawnOne(this.spawnQueue.pop());
        this.spawnTimer = rand(0.35, 0.7);
      }
      if (!this.spawnQueue.length && alive === 0) {
        this.waveTimer = 1.6;
        this.waveState = 'waveEnd';
      }
    } else if (this.waveState === 'waveEnd') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        if (this.waveIndex + 1 < this.arena.waves.length) this.startWave(this.waveIndex + 1);
        else this.onArenaCleared();
      }
    } else if (this.waveState === 'cleared') {
      if (this.arena.boss && !this.boss && this.waveTimer > 0) {
        this.waveTimer -= dt;
        if (this.waveTimer <= 0) this.spawnBoss();
      }
    }

    // entities
    for (const e of this.enemies) e.update(dt, this);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead && (e.isBoss ? e.deathT > 2.4 : e.deathT > 0.05)) this.enemies.splice(i, 1);
    }
    for (const pr of this.projectiles) pr.update(dt, this);
    for (let i = this.projectiles.length - 1; i >= 0; i--) if (this.projectiles[i].dead) this.projectiles.splice(i, 1);
    for (const h of this.hazards) h.update(dt, this);
    for (let i = this.hazards.length - 1; i >= 0; i--) if (this.hazards[i].dead) this.hazards.splice(i, 1);
    for (const pk of this.pickups) pk.update(dt, this);
    for (let i = this.pickups.length - 1; i >= 0; i--) if (this.pickups[i].dead) this.pickups.splice(i, 1);
    for (let i = this.deaths.length - 1; i >= 0; i--) { this.deaths[i].t += dt; if (this.deaths[i].t > 0.6) this.deaths.splice(i, 1); }

    // boss storm markers
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const m = this.markers[i];
      m.t += dt;
      if (!m.done && m.t > m.delay) {
        m.done = true;
        FX.ring(m.x, m.y - 6, 6, 56, '#ffd08a', 0.35, 4);
        FX.burst(m.x, m.y - 10, 14, { color: '#ffe9a8', angle: -Math.PI / 2, spdMin: 100, spdMax: 300, size: 2, lifeMax: 0.4 });
        AudioSys.play('sfx_attack', 0.6, 0.7);
        cam.addShake(6);
        const p = this.player;
        if (!p.dead && Math.abs(p.x - m.x) < 44 && p.y > this.groundY - 30) p.takeDamage(15, m.x, this);
      }
      if (m.t > m.delay + 0.5) this.markers.splice(i, 1);
    }

    // portal
    if (this.portal) {
      this.portal.t += dt;
      if (Math.random() < 0.5) {
        FX.burst(this.portal.x + rand(-14, 14), this.groundY - rand(0, 70), 1, {
          color: '#8ff0ff', spdMin: 10, spdMax: 50, size: 2, lifeMax: 0.6, grav: -80
        });
      }
      const p = this.player;
      if (p.x > this.portal.x - 34) this.nextArena();
    }
  }

  nextArena() {
    const next = this.arenaIndex + 1;
    if (next >= ARENAS.length) { this.finished = true; return; }
    this.arenaIndex = next;
    this.arena = ARENAS[next];
    this.width = this.arena.width;
    this.groundY = this.arena.groundY;
    this.enemies.length = 0; this.projectiles.length = 0; this.hazards.length = 0;
    this.pickups.length = 0; this.markers.length = 0; this.portal = null;
    this.player.x = 90; this.player.y = this.groundY; this.player.vx = 0; this.player.vy = 0;
    this.player.heal(28);
    this.player.energy = this.player.maxEnergy;
    this.waveIndex = 0;
    this.showBanner(this.arena.name, this.arena.sub, 2.8);
    AudioSys.playMusic(this.arena.music);
    cam.snap(this.player.x, this.width);
    this.startWave(0);
    this.saveCheckpoint();
  }

  saveCheckpoint() {
    if (window.Game && Game.saveProgress) Game.saveProgress(this);
  }

  /* ---------------- drawing ---------------- */
  drawBackground() {
    const a = this.arena;
    for (const L of a.layers) {
      const img = IMG[L.img];
      if (!img || !img.width) continue;
      const s = L.scale || 1;
      if (L.stretch) {
        ctx.drawImage(img, 0, 0, VW, VH);
        continue;
      }
      const w = img.width * s, h = img.height * s;
      const bottom = this.groundY + (L.bottom || 0);
      const y = bottom - h;
      let off = -(cam.x * L.p) % w;
      if (off > 0) off -= w;
      for (let x = off; x < VW; x += w) ctx.drawImage(img, x, y, w, h);
    }
    // ground
    const gt = IMG.ground_top, gf = IMG.ground_fill;
    const off = -((cam.x) % 16);
    if (gt) {
      for (let x = off - 16; x < VW + 16; x += 16) ctx.drawImage(gt, x, this.groundY - 10, 16, 16);
    }
    if (gf) {
      for (let y = this.groundY + 6; y < VH; y += 16) {
        for (let x = off - 16; x < VW + 16; x += 16) ctx.drawImage(gf, x, y, 16, 16);
      }
    }
    // props (world space)
    for (const pr of a.props) {
      const img = IMG[pr.img];
      if (!img || !img.width) continue;
      const s = pr.s || 1;
      const w = img.width * s, h = img.height * s;
      const x = pr.x - cam.x - w / 2;
      if (x + w < -20 || x > VW + 20) continue;
      ctx.globalAlpha = 0.92;
      ctx.drawImage(img, x, pr.y - h, w, h);
      ctx.globalAlpha = 1;
    }
    // portal
    if (this.portal) {
      const px = this.portal.x - cam.x;
      const t = this.portal.t;
      ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createLinearGradient(px, this.groundY - 80, px, this.groundY);
      grd.addColorStop(0, 'rgba(120,230,255,0)');
      grd.addColorStop(0.5, 'rgba(120,230,255,' + (0.35 + Math.sin(t * 4) * 0.1) + ')');
      grd.addColorStop(1, 'rgba(180,250,255,0.75)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(px, this.groundY - 42, 26 + Math.sin(t * 3) * 3, 44, 0, 0, 7);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  draw() {
    this.drawBackground();

    // death fx
    for (const d of this.deaths) {
      const a = ASSETS[d.anim] || ASSETS.fx_death;
      const f = Math.min(a.n - 1, Math.floor((d.t / 0.6) * a.n));
      drawAnim(d.anim, f, d.x - cam.x, d.y, 1, d.scale || 1, 0, 0, 1 - d.t / 0.6);
    }
    // markers (telegraphs)
    for (const m of this.markers) {
      const k = clamp(m.t / m.delay, 0, 1);
      const x = m.x - cam.x;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 + k * 0.5;
      ctx.strokeStyle = '#ffd08a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, m.y - 2, 44 * (0.6 + k * 0.5), 9, 0, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // entities sorted by depth
    const list = [];
    for (const e of this.enemies) if (!e.dead) list.push(e);
    for (const pk of this.pickups) list.push(pk);
    if (this.player && !this.player.dead) list.push(this.player);
    list.sort((a, b) => (a.y || 0) - (b.y || 0));

    for (const o of list) {
      ctx.save();
      ctx.translate(-cam.x, 0);
      o.draw();
      ctx.restore();
    }
    for (const pr of this.projectiles) { ctx.save(); ctx.translate(-cam.x, 0); pr.draw(); ctx.restore(); }
    for (const h of this.hazards) { ctx.save(); ctx.translate(-cam.x, 0); h.draw(); ctx.restore(); }
  }
}

'use strict';

/* ============================================================
   UI kit + 6 screens: menu, shop, settings, stages, chars, pause
   ============================================================ */

const THEME = {
  bg0: '#070b14', bg1: '#0d1524', bg2: '#132033',
  panel: 'rgba(14,24,40,0.94)', panelHi: 'rgba(20,36,58,0.96)',
  stroke: '#2d5a7a', strokeHi: '#6fdcff',
  gold: '#ffcf6a', gold2: '#ff9d3c',
  cyan: '#7fe3ff', text: '#dff4ff', dim: '#8fb6cd',
  red: '#ff6b7a', green: '#8dffb8', violet: '#c9a4ff'
};

const I18N = {
  ar: {
    start: 'ابدأ اللعبة', cont: 'متابعة', settings: 'الإعدادات', exit: 'خروج',
    shop: 'المتجر', weapons: 'أسلحة', chars: 'شخصيات', clothes: 'ملابس',
    buy: 'شراء', owned: 'مملوك', equip: 'استخدم', equipped: 'مستخدم',
    coins: 'كويز', back: 'رجوع', save: 'حفظ', sound: 'الصوت', music: 'الموسيقى',
    quality: 'الجودة', lang: 'اللغة', controls: 'التحكم', high: 'عالية', low: 'منخفضة',
    stages: 'اختار المرحلة', locked: 'مقفولة', play: 'العب', pause: 'توقف',
    resume: 'استكمال', restart: 'من جديد', menu: 'القائمة الرئيسية',
    profile: 'البروفايل', newp: 'بروفايل جديد', name: 'الاسم', avatar: 'الصورة', create: 'إنشاء',
    progress: 'التقدم', achievements: 'إنجازات', best: 'أفضل نتيجة', kills: 'قتلى',
    select: 'اختار', selected: 'مختار', hp: 'دم', speed: 'سرعة', skill: 'مهارة',
    stage: 'مرحلة', boss: 'الزعيم', dmg: 'ضرر', range: 'مدى', spd: 'سرعة',
    stagecleared: 'خلصت', coinsfrom: 'الكويز بيتجمع من قتل الأعداء والزعماء'
  },
  en: {
    start: 'START GAME', cont: 'CONTINUE', settings: 'SETTINGS', exit: 'EXIT',
    shop: 'SHOP', weapons: 'WEAPONS', chars: 'HEROES', clothes: 'CLOAKS',
    buy: 'BUY', owned: 'OWNED', equip: 'EQUIP', equipped: 'EQUIPPED',
    coins: 'COINS', back: 'BACK', save: 'SAVE', sound: 'SOUND', music: 'MUSIC',
    quality: 'QUALITY', lang: 'LANGUAGE', controls: 'CONTROLS', high: 'HIGH', low: 'LOW',
    stages: 'SELECT STAGE', locked: 'LOCKED', play: 'PLAY', pause: 'PAUSED',
    resume: 'RESUME', restart: 'RESTART', menu: 'MAIN MENU',
    profile: 'PROFILE', newp: 'NEW PROFILE', name: 'NAME', avatar: 'AVATAR', create: 'CREATE',
    progress: 'PROGRESS', achievements: 'ACHIEVEMENTS', best: 'BEST', kills: 'KILLS',
    select: 'SELECT', selected: 'SELECTED', hp: 'HP', speed: 'SPEED', skill: 'SKILL',
    stage: 'STAGE', boss: 'BOSS', dmg: 'DMG', range: 'RANGE', spd: 'SPD',
    stagecleared: 'CLEARED', coinsfrom: 'Coins drop from kills and bosses'
  }
};

function lang() { return (Meta.data.settings && Meta.data.settings.lang) || 'ar'; }
function t(k) { const L = I18N[lang()] || I18N.ar; return L[k] || k; }
function isAr() { return lang() === 'ar'; }

/* ---------- drawing kit ---------- */
function panel(x, y, w, h, title, accent) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, 'rgba(18,32,52,0.97)');
  g.addColorStop(1, 'rgba(9,16,28,0.97)');
  ctx.fillStyle = g;
  roundRect(x, y, w, h, 7); ctx.fill();
  ctx.strokeStyle = accent || THEME.stroke; ctx.lineWidth = 1.6;
  roundRect(x, y, w, h, 7); ctx.stroke();
  if (title) {
    ctx.fillStyle = 'rgba(10,20,34,0.98)';
    roundRect(x + 1, y + 1, w - 2, 22, 6); ctx.fill();
    ctx.strokeStyle = accent || THEME.stroke; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x + 2, y + 23); ctx.lineTo(x + w - 2, y + 23); ctx.stroke();
    text(title, x + w / 2, y + 12, 11, THEME.gold);
  }
}

function icon(name, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color || THEME.cyan;
  ctx.fillStyle = color || THEME.cyan;
  ctx.lineWidth = Math.max(1.2, s * 0.13);
  ctx.lineCap = 'round';
  const k = s / 2;
  switch (name) {
    case 'play':
      ctx.beginPath(); ctx.moveTo(-k * 0.5, -k); ctx.lineTo(k * 0.85, 0); ctx.lineTo(-k * 0.5, k); ctx.closePath(); ctx.fill();
      break;
    case 'sword':
      ctx.beginPath(); ctx.moveTo(-k * 0.7, k * 0.7); ctx.lineTo(k * 0.6, -k * 0.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.8, k * 0.2); ctx.lineTo(-k * 0.2, k * 0.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.85, k * 0.85); ctx.lineTo(-k * 0.35, k * 0.35); ctx.stroke();
      break;
    case 'w_katana':
      ctx.beginPath(); ctx.moveTo(-k * 0.15, k * 0.45); ctx.quadraticCurveTo(k * 0.55, -k * 0.15, k * 0.62, -k * 0.92); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.34, k * 0.34); ctx.lineTo(k * 0.1, k * 0.12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.34, k * 0.34); ctx.lineTo(-k * 0.82, k * 0.82); ctx.stroke();
      break;
    case 'w_daggers':
      ctx.beginPath(); ctx.moveTo(-k * 0.82, k * 0.82); ctx.lineTo(-k * 0.05, k * 0.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k * 0.82, k * 0.82); ctx.lineTo(k * 0.05, k * 0.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.5, k * 0.02); ctx.lineTo(-k * 0.02, k * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k * 0.5, k * 0.02); ctx.lineTo(k * 0.02, k * 0.5); ctx.stroke();
      break;
    case 'w_greatsword':
      ctx.beginPath();
      ctx.moveTo(-k * 0.3, k * 0.35); ctx.lineTo(k * 0.3, k * 0.35);
      ctx.lineTo(k * 0.2, -k * 0.9); ctx.lineTo(0, -k * 1.05); ctx.lineTo(-k * 0.2, -k * 0.9);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-k * 0.72, k * 0.4); ctx.lineTo(k * 0.72, k * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, k * 0.4); ctx.lineTo(0, k * 0.92); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, k * 0.98, k * 0.13, 0, 7); ctx.fill();
      break;
    case 'w_spear':
      ctx.beginPath(); ctx.moveTo(-k * 0.85, k * 0.85); ctx.lineTo(k * 0.42, -k * 0.42); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k * 0.34, -k * 0.34); ctx.lineTo(k * 0.92, -k * 0.92); ctx.lineTo(k * 0.78, -k * 0.28); ctx.closePath(); ctx.fill();
      break;
    case 'w_scythe':
      ctx.beginPath(); ctx.moveTo(-k * 0.75, k * 0.9); ctx.lineTo(k * 0.18, -k * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k * 0.18, -k * 0.55); ctx.quadraticCurveTo(k * 0.92, -k * 0.85, k * 0.72, k * 0.1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k * 0.55, -k * 0.42); ctx.lineTo(k * 0.72, k * 0.1); ctx.stroke();
      break;
    case 'w_shadowfang':
      ctx.beginPath();
      ctx.moveTo(-k * 0.35, k * 0.9); ctx.lineTo(-k * 0.15, k * 0.35); ctx.lineTo(-k * 0.42, k * 0.1);
      ctx.lineTo(-k * 0.08, -k * 0.2); ctx.lineTo(-k * 0.3, -k * 0.5); ctx.lineTo(k * 0.12, -k * 0.95);
      ctx.lineTo(k * 0.34, -k * 0.35); ctx.lineTo(k * 0.02, -k * 0.1); ctx.lineTo(k * 0.3, k * 0.25);
      ctx.lineTo(k * 0.02, k * 0.55); ctx.closePath(); ctx.fill();
      break;
    case 'w_staff':
      ctx.beginPath(); ctx.moveTo(-k * 0.55, k * 0.95); ctx.lineTo(k * 0.22, -k * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.arc(k * 0.38, -k * 0.62, k * 0.32, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(k * 0.38, -k * 0.62, k * 0.12, 0, 7); ctx.fill();
      break;
    case 'gear':
      ctx.beginPath(); ctx.arc(0, 0, k * 0.45, 0, 7); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * k * 0.6, Math.sin(a) * k * 0.6);
        ctx.lineTo(Math.cos(a) * k * 0.95, Math.sin(a) * k * 0.95);
        ctx.stroke();
      }
      break;
    case 'exit':
      ctx.beginPath(); ctx.arc(0, 0, k * 0.8, Math.PI * 0.25, Math.PI * 1.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k * 0.1, -k * 0.9); ctx.lineTo(k * 0.1, k * 0.9); ctx.stroke();
      break;
    case 'coin':
      ctx.beginPath(); ctx.arc(0, 0, k * 0.85, 0, 7); ctx.stroke();
      text('$', 0, 1, s * 0.75, color || THEME.gold);
      break;
    case 'lock':
      ctx.beginPath(); ctx.rect(-k * 0.7, -k * 0.1, k * 1.4, k * 0.95); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -k * 0.2, k * 0.45, Math.PI, 0); ctx.stroke();
      break;
    case 'star':
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const r = i % 2 ? k * 0.45 : k;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
      break;
    case 'trophy':
      ctx.beginPath(); ctx.rect(-k * 0.6, -k * 0.85, k * 1.2, k * 0.9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, k * 0.05); ctx.lineTo(0, k * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.5, k * 0.85); ctx.lineTo(k * 0.5, k * 0.85); ctx.stroke();
      break;
    case 'sound':
      ctx.beginPath(); ctx.moveTo(-k * 0.8, -k * 0.35); ctx.lineTo(-k * 0.3, -k * 0.35);
      ctx.lineTo(k * 0.1, -k * 0.85); ctx.lineTo(k * 0.1, k * 0.85); ctx.lineTo(-k * 0.3, k * 0.35);
      ctx.lineTo(-k * 0.8, k * 0.35); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(k * 0.25, 0, k * 0.5, -0.9, 0.9); ctx.stroke();
      break;
    case 'music':
      ctx.beginPath(); ctx.moveTo(-k * 0.3, k * 0.6); ctx.lineTo(-k * 0.3, -k * 0.7); ctx.lineTo(k * 0.75, -k * 0.95);
      ctx.lineTo(k * 0.75, k * 0.35); ctx.stroke();
      ctx.beginPath(); ctx.arc(-k * 0.55, k * 0.6, k * 0.28, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(k * 0.5, k * 0.35, k * 0.28, 0, 7); ctx.fill();
      break;
    case 'globe':
      ctx.beginPath(); ctx.arc(0, 0, k * 0.85, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, k * 0.35, k * 0.85, 0, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.85, 0); ctx.lineTo(k * 0.85, 0); ctx.stroke();
      break;
    case 'chip':
      ctx.beginPath(); ctx.rect(-k * 0.6, -k * 0.6, k * 1.2, k * 1.2); ctx.stroke();
      ctx.beginPath(); ctx.rect(-k * 0.25, -k * 0.25, k * 0.5, k * 0.5); ctx.fill();
      break;
    case 'home':
      ctx.beginPath(); ctx.moveTo(-k * 0.85, 0); ctx.lineTo(0, -k * 0.8); ctx.lineTo(k * 0.85, 0); ctx.stroke();
      ctx.beginPath(); ctx.rect(-k * 0.55, -k * 0.05, k * 1.1, k * 0.85); ctx.stroke();
      break;
    case 'back':
      ctx.beginPath(); ctx.moveTo(k * 0.6, -k * 0.7); ctx.lineTo(-k * 0.5, 0); ctx.lineTo(k * 0.6, k * 0.7); ctx.stroke();
      break;
    case 'hero':
      ctx.beginPath(); ctx.arc(0, -k * 0.45, k * 0.35, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -k * 0.1); ctx.lineTo(0, k * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.55, k * 0.9); ctx.lineTo(0, k * 0.35); ctx.lineTo(k * 0.55, k * 0.9); ctx.stroke();
      break;
    case 'cloak':
      ctx.beginPath(); ctx.moveTo(-k * 0.7, -k * 0.5); ctx.lineTo(k * 0.7, -k * 0.5);
      ctx.lineTo(k * 0.9, k * 0.85); ctx.lineTo(-k * 0.9, k * 0.85); ctx.closePath(); ctx.stroke();
      break;
    default:
      ctx.beginPath(); ctx.arc(0, 0, k * 0.6, 0, 7); ctx.stroke();
  }
  ctx.restore();
}

const Screens = {
  buttons: [],
  nameBuf: '',
  avatarPick: 0,
  shopTab: 'weapons',
  settingsReturn: 'menu',
  editingName: false,

  hit(taps) {
    for (const tp of taps) {
      for (const b of this.buttons) {
        if (tp.x >= b.x && tp.x <= b.x + b.w && tp.y >= b.y && tp.y <= b.y + b.h) return b.id;
      }
    }
    return null;
  },

  push(id, x, y, w, h) { this.buttons.push({ id, x, y, w, h }); },

  bigBtn(id, label, iconName, x, y, w, h, primary) {
    const hot = Input.taps.some(tp => tp.x >= x && tp.x <= x + w && tp.y >= y && tp.y <= y + h);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    if (primary) { g.addColorStop(0, hot ? '#2a6f92' : '#1d5474'); g.addColorStop(1, '#0e2740'); }
    else { g.addColorStop(0, hot ? '#1b3048' : '#14243a'); g.addColorStop(1, '#0a1524'); }
    ctx.fillStyle = g;
    roundRect(x, y, w, h, 6); ctx.fill();
    ctx.strokeStyle = primary ? THEME.strokeHi : THEME.stroke;
    ctx.lineWidth = primary ? 2 : 1.3;
    roundRect(x, y, w, h, 6); ctx.stroke();
    if (iconName) icon(iconName, x + 22, y + h / 2, h * 0.52, primary ? THEME.cyan : THEME.dim);
    text(label, x + w / 2 + (iconName ? 8 : 0), y + h / 2 + 1, h > 30 ? 14 : 11, primary ? THEME.text : '#bcd8ea');
    this.push(id, x, y, w, h);
  },

  smallBtn(id, label, x, y, w, h, on) {
    const hot = Input.taps.some(tp => tp.x >= x && tp.x <= x + w && tp.y >= y && tp.y <= y + h);
    ctx.fillStyle = on ? (hot ? '#1f5d7d' : '#184a66') : (hot ? '#1a2c40' : '#101d2e');
    roundRect(x, y, w, h, 5); ctx.fill();
    ctx.strokeStyle = on ? THEME.strokeHi : THEME.stroke; ctx.lineWidth = on ? 1.8 : 1.1;
    roundRect(x, y, w, h, 5); ctx.stroke();
    text(label, x + w / 2, y + h / 2 + 1, 10, on ? THEME.text : THEME.dim);
    this.push(id, x, y, w, h);
  },

  coinChip(x, y) {
    const p = Meta.profile;
    ctx.fillStyle = 'rgba(10,20,32,0.9)';
    roundRect(x - 62, y - 11, 84, 22, 11); ctx.fill();
    ctx.strokeStyle = THEME.gold; ctx.lineWidth = 1.2;
    roundRect(x - 62, y - 11, 84, 22, 11); ctx.stroke();
    icon('coin', x - 48, y, 14, THEME.gold);
    text(String(p ? p.coins : 0), x - 10, y + 1, 12, THEME.gold, 'right');
  },

  profileChip(x, y) {
    const p = Meta.profile;
    if (!p) return;
    ctx.fillStyle = 'rgba(10,20,32,0.9)';
    roundRect(x, y - 13, 132, 26, 6); ctx.fill();
    ctx.strokeStyle = THEME.stroke; ctx.lineWidth = 1.1;
    roundRect(x, y - 13, 132, 26, 6); ctx.stroke();
    ctx.fillStyle = AVATAR_COLORS[p.avatar % AVATAR_COLORS.length];
    ctx.beginPath(); ctx.arc(x + 14, y, 9, 0, 7); ctx.fill();
    text(AVATARS[p.avatar] || 'أ', x + 14, y + 1, 9, '#04121c');
    text(p.name, x + 28, y + 1, 11, THEME.text, 'left');
  },

  bar(x, y, w, h, k, color) {
    ctx.fillStyle = 'rgba(4,10,18,0.9)';
    roundRect(x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = color;
    roundRect(x, y, Math.max(2, w * clamp(k, 0, 1)), h, h / 2); ctx.fill();
  },

  /* ---------------- 1. MAIN MENU ---------------- */
  drawMenu() {
    this.buttons = [];
    // art background
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#0a1526'); g.addColorStop(0.6, '#060a14'); g.addColorStop(1, '#0b1220');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    drawGlow(GLOW.cyan, 150, 210, 320, 0.16);
    drawGlow(GLOW.violet, 40, 60, 200, 0.1);
    // ground silhouette
    ctx.fillStyle = '#070d17';
    ctx.beginPath(); ctx.moveTo(0, 300);
    for (let x = 0; x <= 330; x += 30) ctx.lineTo(x, 300 - Math.sin(x * 0.05) * 8);
    ctx.lineTo(330, VH); ctx.lineTo(0, VH); ctx.closePath(); ctx.fill();
    const p = Meta.profile;
    const skin = (p && Meta.char().skin) === 'shadow' ? 'hero_idle' : 'adv_idle';
    drawAnim(skin, Math.floor(performance.now() / 130) % ASSETS[skin].n, 150, 300, 1, 3.0, 1.6, 0);

    text('SHADOW BLADE', 470, 54, 30, '#eafcff');
    text(isAr() ? 'ظل السيف' : 'SHADOW BLADE', 470, 80, 14, THEME.cyan);

    this.profileChip(18, 24);
    this.coinChip(614, 24);

    const bw = 210, bx = 470 - bw / 2;
    this.bigBtn('start', t('start'), 'play', bx, 104, bw, 38, true);
    this.bigBtn('continue', t('cont'), 'back', bx, 150, bw, 30, false);
    this.bigBtn('settings', t('settings'), 'gear', bx, 186, bw, 30, false);
    this.bigBtn('shop', t('shop'), 'coin', bx, 222, bw, 30, false);
    this.bigBtn('exit', t('exit'), 'exit', bx, 258, bw, 26, false);
    text(isAr() ? 'لمس · موبايل بالعرض' : 'TOUCH · LANDSCAPE', 470, 300, 8, THEME.dim);
  },

  /* ---------------- 2. SHOP ---------------- */
  drawShop() {
    this.buttons = [];
    ctx.fillStyle = '#070c15'; ctx.fillRect(0, 0, VW, VH);
    drawGlow(GLOW.gold, VW * 0.75, 40, 220, 0.08);
    panel(10, 8, 620, 344, null, THEME.gold);
    // wooden header
    const g = ctx.createLinearGradient(0, 8, 0, 40);
    g.addColorStop(0, '#5a3a22'); g.addColorStop(1, '#2e1c11');
    ctx.fillStyle = g; roundRect(11, 9, 618, 30, 6); ctx.fill();
    ctx.strokeStyle = THEME.gold; ctx.lineWidth = 1.4; roundRect(11, 9, 618, 30, 6); ctx.stroke();
    text(t('shop'), VW / 2, 24, 14, THEME.gold);
    this.coinChip(614, 24);
    this.smallBtn('back', t('back'), 24, 14, 56, 20, false);

    const tabs = [['weapons', t('weapons')], ['chars', t('chars')], ['clothes', t('clothes')]];
    tabs.forEach((tab, i) => {
      this.smallBtn('tab:' + tab[0], tab[1], 190 + i * 90, 44, 84, 22, this.shopTab === tab[0]);
    });

    const p = Meta.profile;
    const items = this.shopTab === 'weapons' ? WEAPONS : (this.shopTab === 'chars' ? CHARS : CLOTHES);
    const cw = 194, chh = 52, gx = 12, gy = 8;
    items.forEach((it, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = 22 + col * (cw + gx), y = 74 + row * (chh + gy);
      const owned = p && (this.shopTab === 'weapons' ? p.ownedWeapons : this.shopTab === 'chars' ? p.ownedChars : p.ownedClothes).includes(it.id);
      const eq = p && (this.shopTab === 'weapons' ? p.weapon : this.shopTab === 'chars' ? p.char : p.cloak) === it.id;
      ctx.fillStyle = eq ? 'rgba(24,62,84,0.95)' : 'rgba(12,22,36,0.95)';
      roundRect(x, y, cw, chh, 5); ctx.fill();
      ctx.strokeStyle = eq ? THEME.strokeHi : (owned ? 'rgba(120,200,160,0.8)' : 'rgba(80,120,150,0.6)');
      ctx.lineWidth = eq ? 1.8 : 1.1; roundRect(x, y, cw, chh, 5); ctx.stroke();
      // icon tile
      ctx.fillStyle = 'rgba(6,14,24,0.9)';
      roundRect(x + 5, y + 5, 42, chh - 10, 4); ctx.fill();
      if (this.shopTab === 'chars') {
        const skin = it.skin === 'shadow' ? 'hero_idle' : 'adv_idle';
        drawAnim(skin, 0, x + 26, y + chh - 8, 1, 0.62, 0.8, 0, null, it.tint);
      } else if (this.shopTab === 'clothes') {
        icon('cloak', x + 26, y + chh / 2, 24, it.color || THEME.dim);
      } else {
        icon('w_' + it.id, x + 26, y + chh / 2, 22, THEME.cyan);
      }
      text(it.name, x + 54, y + 15, 11, THEME.text, 'left');
      if (this.shopTab === 'weapons') {
        text(t('dmg') + ' ' + it.dmg.toFixed(2) + ' · ' + t('spd') + ' ' + it.spd.toFixed(2) + ' · ' + t('range') + ' ' + it.range.toFixed(2),
          x + 54, y + 30, 7.5, THEME.dim, 'left');
      } else if (this.shopTab === 'chars') {
        text(t('hp') + ' ' + it.hp + ' · ' + t('speed') + ' ' + it.speed.toFixed(2), x + 54, y + 30, 7.5, THEME.dim, 'left');
      } else {
        text(it.color ? 'لون الإضاءة' : '—', x + 54, y + 30, 7.5, THEME.dim, 'left');
      }
      if (eq) text(t('equipped'), x + cw - 8, y + 14, 8, THEME.strokeHi, 'right');
      else if (owned) text(t('equip'), x + cw - 8, y + 14, 8, THEME.green, 'right');
      else { icon('coin', x + cw - 44, y + 14, 11, THEME.gold); text(String(it.price), x + cw - 8, y + 15, 9, THEME.gold, 'right'); }
      this.push('buy:' + this.shopTab + ':' + it.id, x, y, cw, chh);
    });
    text(t('coinsfrom'), VW / 2, 340, 8, THEME.dim);
  },

  /* ---------------- 3. SETTINGS ---------------- */
  drawSettings() {
    this.buttons = [];
    ctx.fillStyle = '#070c15'; ctx.fillRect(0, 0, VW, VH);
    panel(60, 14, 520, 330, t('settings'), THEME.strokeHi);
    const st = Meta.data.settings;

    const rows = [
      ['sound', 'sound', 'sfx', st.sfx],
      ['music', 'music', 'music', st.music]
    ];
    let y = 52;
    for (const [key, ic, field, val] of rows) {
      icon(ic, 84, y + 10, 18, THEME.cyan);
      text(t(key), 104, y + 10, 11, THEME.text, 'left');
      this.bar(230, y + 3, 180, 12, val, THEME.cyan);
      this.smallBtn('dec:' + field, '−', 420, y, 30, 20, false);
      this.smallBtn('inc:' + field, '+', 456, y, 30, 20, false);
      text(Math.round(val * 100) + '%', 400, y + 10, 9, THEME.dim, 'right');
      y += 40;
    }
    // quality
    icon('chip', 84, y + 10, 18, THEME.violet);
    text(t('quality'), 104, y + 10, 11, THEME.text, 'left');
    this.smallBtn('q:low', t('low'), 250, y, 70, 20, st.quality === 'low');
    this.smallBtn('q:high', t('high'), 330, y, 70, 20, st.quality === 'high');
    y += 40;
    // language
    icon('globe', 84, y + 10, 18, THEME.green);
    text(t('lang'), 104, y + 10, 11, THEME.text, 'left');
    this.smallBtn('lang:ar', 'العربية', 250, y, 80, 20, st.lang === 'ar');
    this.smallBtn('lang:en', 'ENGLISH', 340, y, 80, 20, st.lang === 'en');
    y += 40;
    // controls summary
    icon('hero', 84, y + 12, 18, THEME.gold);
    text(t('controls'), 104, y + 12, 11, THEME.text, 'left');
    text(isAr() ? 'جويستيك شمال · ٥ أزرار يمين' : 'left stick · 5 buttons right', 250, y + 12, 9, THEME.dim, 'left');
    y += 40;
    this.bigBtn('save', t('save'), null, 200, y + 6, 110, 28, true);
    this.bigBtn('back', t('back'), 'back', 330, y + 6, 110, 28, false);
  },

  /* ---------------- 4. STAGE SELECT (map) ---------------- */
  drawStages() {
    this.buttons = [];
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#0a1626'); g.addColorStop(1, '#060a12');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    drawGlow(GLOW.cyan, VW * 0.5, 330, 520, 0.08);
    text(t('stages'), VW / 2, 22, 16, THEME.text);
    this.smallBtn('back', t('back'), 24, 12, 60, 20, false);
    this.coinChip(614, 22);

    const p = Meta.profile;
    const nodes = [[92, 250], [250, 150], [420, 235], [560, 120]];
    // path
    ctx.strokeStyle = 'rgba(110,170,210,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(nodes[0][0], nodes[0][1]);
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i];
      ctx.quadraticCurveTo((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 24, b[0], b[1]);
    }
    ctx.stroke(); ctx.setLineDash([]);

    nodes.forEach((n, i) => {
      const locked = p ? i > p.unlocked : true;
      const done = p ? i < p.unlocked : false;
      const hot = Input.taps.some(tp => Math.hypot(tp.x - n[0], tp.y - n[1]) < 30);
      drawGlow(locked ? GLOW.violet : (done ? GLOW.gold : GLOW.cyan), n[0], n[1], hot ? 96 : 78, hot ? 0.4 : 0.26);
      ctx.beginPath(); ctx.arc(n[0], n[1], 22, 0, 7);
      ctx.fillStyle = locked ? 'rgba(20,18,30,0.95)' : 'rgba(18,48,68,0.95)'; ctx.fill();
      ctx.strokeStyle = locked ? 'rgba(110,100,140,0.8)' : (done ? THEME.gold : THEME.strokeHi);
      ctx.lineWidth = 2; ctx.stroke();
      if (locked) icon('lock', n[0], n[1], 18, 'rgba(160,150,180,0.9)');
      else text(String(i + 1), n[0], n[1] + 1, 16, done ? THEME.gold : THEME.text);
      if (done) icon('star', n[0] + 18, n[1] - 18, 11, THEME.gold);
      text(STAGES[i].name, n[0], n[1] + 34, 9, locked ? 'rgba(140,140,160,0.8)' : THEME.text);
      text(STAGES[i].boss, n[0], n[1] + 46, 8, locked ? 'rgba(120,120,140,0.7)' : THEME.gold);
      this.push(locked ? 'locked' : 'stage:' + i, n[0] - 30, n[1] - 30, 60, 60);
    });

    // progress + achievements
    panel(18, 292, 604, 58, null, THEME.stroke);
    icon('trophy', 44, 321, 20, THEME.gold);
    text(t('progress'), 64, 308, 9, THEME.dim, 'left');
    const unlockedN = p ? p.unlocked + 1 : 0;
    this.bar(64, 318, 120, 8, unlockedN / STAGES.length, THEME.cyan);
    text(unlockedN + '/' + STAGES.length, 192, 322, 8, THEME.dim, 'left');
    text(t('achievements'), 250, 308, 9, THEME.dim, 'left');
    const ach = [
      ['star', (p && p.kills >= 10), (p ? p.kills : 0) + ' ' + t('kills')],
      ['trophy', (p && p.bestScore >= 1500), t('best') + ' ' + (p ? p.bestScore : 0)],
      ['coin', (p && p.coins >= 500), (p ? p.coins : 0) + ' ' + t('coins')]
    ];
    ach.forEach((a, i) => {
      const ax = 268 + i * 118;
      icon(a[0], ax, 322, 16, a[1] ? THEME.gold : 'rgba(90,110,130,0.7)');
      text(a[2], ax + 14, 322, 8, a[1] ? THEME.text : 'rgba(120,140,160,0.8)', 'left');
    });
  },

  /* ---------------- 5. CHARACTER SELECT ---------------- */
  drawChars() {
    this.buttons = [];
    ctx.fillStyle = '#070c15'; ctx.fillRect(0, 0, VW, VH);
    drawGlow(GLOW.violet, VW * 0.5, 60, 300, 0.1);
    text(isAr() ? 'اختار الشخصية' : 'SELECT HERO', VW / 2, 22, 16, THEME.text);
    this.smallBtn('back', t('back'), 24, 12, 60, 20, false);
    this.coinChip(614, 22);

    const p = Meta.profile;
    const cw = 148, chh = 236, gap = 8;
    const total = CHARS.length * cw + (CHARS.length - 1) * gap;
    let x = (VW - total) / 2;
    for (const c of CHARS) {
      const owned = p && p.ownedChars.includes(c.id);
      const sel = p && p.char === c.id;
      const hot = Input.taps.some(tp => tp.x >= x && tp.x <= x + cw && tp.y >= 44 && tp.y <= 44 + chh);
      ctx.fillStyle = sel ? 'rgba(24,60,84,0.96)' : (hot ? 'rgba(16,30,46,0.96)' : 'rgba(10,18,30,0.96)');
      roundRect(x, 44, cw, chh, 7); ctx.fill();
      ctx.strokeStyle = sel ? THEME.strokeHi : (owned ? 'rgba(90,150,180,0.7)' : 'rgba(70,90,110,0.6)');
      ctx.lineWidth = sel ? 2.2 : 1.2;
      roundRect(x, 44, cw, chh, 7); ctx.stroke();

      // portrait area (clipped so long weapons stay inside the card)
      ctx.save();
      roundRect(x + 6, 50, cw - 12, 92, 5); ctx.clip();
      ctx.fillStyle = 'rgba(6,12,22,0.95)';
      ctx.fillRect(x + 6, 50, cw - 12, 92);
      const skin = c.skin === 'shadow' ? 'hero_idle' : 'adv_idle';
      const pg = c.id === 'knight' ? GLOW.gold : c.id === 'mage' ? GLOW.violet : (c.skin === 'shadow' ? GLOW.cyan : GLOW.gold);
      drawGlow(pg, x + cw / 2, 120, 90, 0.22);
      drawAnim(skin, 0, x + cw / 2, 140, 1, 1.28 * (c.size || 1), 1.2, 0, null, c.tint);
      icon(c.gear || 'sword', x + cw - 22, 68, 21, c.tint || THEME.gold);
      ctx.restore();
      ctx.strokeStyle = 'rgba(70,110,140,0.5)'; ctx.lineWidth = 1;
      roundRect(x + 6, 50, cw - 12, 92, 5); ctx.stroke();

      text(c.name, x + cw / 2, 156, 12, sel ? THEME.strokeHi : THEME.text);
      // stats
      text(t('hp'), x + 12, 176, 8, THEME.dim, 'left');
      this.bar(x + 40, 172, cw - 52, 6, c.hp / 150, THEME.red);
      text(t('speed'), x + 12, 192, 8, THEME.dim, 'left');
      this.bar(x + 40, 188, cw - 52, 6, c.speed / 1.3, THEME.green);
      text(t('skill'), x + 12, 208, 8, THEME.dim, 'left');
      const sk = c.skill === 'storm' ? (isAr() ? 'عاصفة الظل' : 'SHADOW STORM')
        : c.skill === 'slam' ? (isAr() ? 'ضربة أرضية' : 'GROUND SLAM')
          : (isAr() ? '٣ قذائف' : 'TRIPLE BOLT');
      text(sk, x + 40, 208, 8.5, THEME.violet, 'left');

      if (!owned) {
        icon('lock', x + cw / 2, 224, 14, 'rgba(170,160,190,0.9)');
        icon('coin', x + cw / 2 - 18, 240, 10, THEME.gold);
        text(String(c.price), x + cw / 2, 241, 9, THEME.gold);
      } else {
        text(sel ? t('selected') : t('select'), x + cw / 2, 236, 10, sel ? THEME.strokeHi : THEME.green);
      }
      this.push('char:' + c.id, x, 44, cw, chh);
      x += cw + gap;
    }
    text(isAr() ? 'الشخصيات المقفولة بتتشرى من المتجر' : 'Locked heroes are bought in the shop', VW / 2, 300, 8.5, THEME.dim);
  },

  /* ---------------- 6. PAUSE ---------------- */
  drawPause(world, player) {
    this.buttons = [];
    ctx.fillStyle = 'rgba(4,8,14,0.72)'; ctx.fillRect(0, 0, VW, VH);
    panel(190, 60, 260, 230, null, THEME.strokeHi);
    text(t('pause'), VW / 2, 84, 20, THEME.text);
    const p = Meta.profile;
    if (p) text(p.name + ' · ' + t('coins') + ' ' + p.coins, VW / 2, 104, 8.5, THEME.dim);
    this.bigBtn('resume', t('resume'), 'play', 220, 120, 200, 34, true);
    this.bigBtn('restart', t('restart'), 'back', 220, 160, 200, 30, false);
    this.bigBtn('menu', t('menu'), 'home', 220, 196, 200, 30, false);
    if (world) {
      text(STAGES[world.stageIndex].name + ' · ' + t('stage') + ' ' + (world.waveIndex + 1), VW / 2, 246, 9, THEME.dim);
    }
  },

  /* ---------------- profiles (entry) ---------------- */
  drawProfiles() {
    this.buttons = [];
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#0a1526'); g.addColorStop(1, '#060a12');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    drawGlow(GLOW.cyan, VW * 0.75, 70, 300, 0.12);
    text('SHADOW BLADE', VW / 2, 34, 24, '#eafcff');
    text(t('profile'), VW / 2, 60, 11, THEME.dim);

    const profs = Meta.data.profiles;
    let y = 82;
    for (let i = 0; i < Math.min(profs.length, 3); i++) {
      const pr = profs[i];
      ctx.fillStyle = 'rgba(12,22,36,0.95)';
      roundRect(160, y, 320, 38, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(90,150,185,0.7)'; ctx.lineWidth = 1.3;
      roundRect(160, y, 320, 38, 5); ctx.stroke();
      ctx.fillStyle = AVATAR_COLORS[pr.avatar % AVATAR_COLORS.length];
      ctx.beginPath(); ctx.arc(182, y + 19, 12, 0, 7); ctx.fill();
      text(AVATARS[pr.avatar] || 'أ', 182, y + 20, 11, '#04121c');
      text(pr.name, 204, y + 14, 12, THEME.text, 'left');
      icon('coin', 204, y + 28, 9, THEME.gold);
      text(pr.coins + ' · ' + t('best') + ' ' + pr.bestScore, 214, y + 28, 8, THEME.dim, 'left');
      text(t('select'), 464, y + 19, 9, THEME.strokeHi, 'right');
      this.push('pick:' + i, 160, y, 320, 38);
      y += 46;
    }

    const fy = Math.max(y + 4, 214);
    panel(160, fy, 320, 96, null, THEME.stroke);
    text(t('newp'), 464, fy + 12, 9, THEME.dim, 'right');
    ctx.fillStyle = 'rgba(4,10,18,0.92)';
    roundRect(172, fy + 22, 190, 24, 4); ctx.fill();
    ctx.strokeStyle = this.editingName ? THEME.strokeHi : THEME.stroke; ctx.lineWidth = 1.1;
    roundRect(172, fy + 22, 190, 24, 4); ctx.stroke();
    text(this.nameBuf || (isAr() ? 'اكتب اسمك…' : 'your name…'), 182, fy + 34, 11,
      this.nameBuf ? THEME.text : 'rgba(120,165,195,0.7)', 'left');
    this.push('name', 172, fy + 22, 190, 24);
    this.bigBtn('create', t('create'), null, 372, fy + 22, 96, 24, true);
    for (let i = 0; i < AVATARS.length; i++) {
      const ax = 186 + i * 34, ay = fy + 66;
      ctx.fillStyle = AVATAR_COLORS[i];
      ctx.globalAlpha = this.avatarPick === i ? 1 : 0.5;
      ctx.beginPath(); ctx.arc(ax, ay, 12, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      text(AVATARS[i], ax, ay + 1, 11, '#04121c');
      this.push('av:' + i, ax - 13, ay - 13, 26, 26);
    }
    text(t('avatar'), 464, fy + 66, 9, THEME.dim, 'right');
  },

  /* ---------------- result ---------------- */
  drawResult(won, world, coinsEarned) {
    this.buttons = [];
    ctx.fillStyle = won ? 'rgba(4,14,22,0.84)' : 'rgba(30,2,6,0.8)'; ctx.fillRect(0, 0, VW, VH);
    panel(180, 50, 280, 250, null, won ? THEME.gold : THEME.red);
    drawGlow(won ? GLOW.gold : GLOW.red, VW / 2, 80, 240, 0.22);
    text(won ? (isAr() ? 'المرحلة خلصت' : 'STAGE CLEAR') : (isAr() ? 'مُت' : 'YOU DIED'),
      VW / 2, 84, 22, won ? THEME.gold : THEME.red);
    if (won) text(STAGES[world.stageIndex].name, VW / 2, 108, 10, THEME.dim);
    text(t('kills') + ' ' + world.kills + ' · ' + t('best') + ' ' + world.bestCombo + ' · ' + world.score,
      VW / 2, 132, 9, THEME.text);
    icon('coin', VW / 2 - 30, 156, 13, THEME.gold);
    text('+' + coinsEarned, VW / 2 + 4, 157, 13, THEME.gold, 'left');
    this.bigBtn('continue', won ? (isAr() ? 'اللي بعدها' : 'NEXT') : (isAr() ? 'حاول تاني' : 'RETRY'), 'play', 220, 180, 200, 32, true);
    this.bigBtn('stages', t('stages'), 'star', 220, 218, 200, 26, false);
    this.bigBtn('menu', t('menu'), 'home', 220, 250, 200, 26, false);
  }
};

'use strict';

/* ============================================================
   HUD, touch controls, menus
   ============================================================ */

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

const CONTROLS = [
  { id: 'attack', x: 574, y: 304, r: 34, label: 'ضربة', key: 'J', color: '#7fe3ff' },
  { id: 'heavy', x: 492, y: 322, r: 24, label: 'ثقيل', key: 'K', color: '#ffb066' },
  { id: 'jump', x: 606, y: 228, r: 24, label: 'قفز', key: 'SPACE', color: '#a9ffcf' },
  { id: 'dash', x: 526, y: 236, r: 22, label: 'تفادي', key: 'L', color: '#c9a4ff' },
  { id: 'skill', x: 432, y: 298, r: 25, label: 'مهارة', key: 'U', color: '#ffe08a' }
];

const UI = {
  buttons: [],
  menuState: null,

  hit(taps) {
    for (const t of taps) {
      for (const b of this.buttons) {
        if (t.x >= b.x && t.x <= b.x + b.w && t.y >= b.y && t.y <= b.y + b.h) return b.id;
      }
    }
    return null;
  },

  drawTouchControls(player, world) {
    Input.buttons = CONTROLS;
    const time = performance.now() / 1000;

    // joystick
    if (Input.joy.active) {
      ctx.globalAlpha = 0.30;
      ctx.fillStyle = '#0b1a2a';
      ctx.beginPath(); ctx.arc(Input.joy.ox, Input.joy.oy, 62, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#3d7fa8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(Input.joy.ox, Input.joy.oy, 62, 0, 7); ctx.stroke();
      const kx = Input.joy.ox + Input.joy.x, ky = Input.joy.oy + Input.joy.y;
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#5fc6f0';
      ctx.beginPath(); ctx.arc(kx, ky, 26, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#5fc6f0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(104, 276, 46, 0, 7); ctx.stroke();
      ctx.globalAlpha = 0.10;
      ctx.fillStyle = '#5fc6f0';
      ctx.beginPath(); ctx.arc(104, 276, 20, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // buttons
    for (const b of CONTROLS) {
      const down = Input.down[b.id];
      const r = b.r * (down ? 0.93 : 1);
      ctx.globalAlpha = down ? 0.55 : 0.34;
      ctx.fillStyle = '#071420';
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 7); ctx.fill();
      ctx.globalAlpha = down ? 1 : 0.75;
      ctx.strokeStyle = b.color; ctx.lineWidth = down ? 3 : 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;

      if (b.id === 'skill') {
        const k = player.skillCd / SKILL_CD;
        if (k > 0) {
          ctx.globalAlpha = 0.72;
          ctx.fillStyle = '#03101a';
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.arc(b.x, b.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
          ctx.closePath(); ctx.fill();
          ctx.globalAlpha = 1;
          text(Math.ceil(player.skillCd) + '', b.x, b.y, 13, '#ffe08a');
        }
      }
      if (b.id === 'dash') {
        const k = player.dashCd / DASH_CD;
        if (k > 0) {
          ctx.globalAlpha = 0.6;
          ctx.fillStyle = '#03101a';
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.arc(b.x, b.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
          ctx.closePath(); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      text(b.label, b.x, b.y + (b.id === 'skill' && player.skillCd > 0 ? 12 : 0), b.id === 'attack' ? 12 : 10, b.color, 'center', 'middle', 'bold');
    }
  },

  drawHUD(player, world) {
    // hp
    const hpK = clamp(player.hp / player.maxHp, 0, 1);
    ctx.globalAlpha = 0.55; ctx.fillStyle = '#040a12';
    roundRect(12, 12, 168, 13, 3); ctx.fill();
    ctx.globalAlpha = 1;
    const grd = ctx.createLinearGradient(12, 0, 180, 0);
    grd.addColorStop(0, '#ff4d5e'); grd.addColorStop(1, '#ff8a5a');
    ctx.fillStyle = grd;
    roundRect(13, 13, 166 * hpK, 11, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,130,0.55)'; ctx.lineWidth = 1;
    roundRect(12.5, 12.5, 167, 12, 3); ctx.stroke();
    text('HP', 20, 18.5, 9, '#ffd7db', 'left');

    // energy
    const enK = clamp(player.energy / player.maxEnergy, 0, 1);
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#040a12';
    roundRect(12, 29, 128, 8, 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#4fd6ff';
    roundRect(13, 30, 126 * enK, 6, 2); ctx.fill();

    // wave / arena
    text(world.arena.name, VW / 2, 16, 11, 'rgba(190,225,245,0.85)');
    if (world.arena.boss && world.waveState !== 'cleared') {
      text('الموجة ' + (world.waveIndex + 1) + ' / ' + world.arena.waves.length, VW / 2, 30, 9, 'rgba(140,180,205,0.8)');
    }

    // score
    text(String(world.score), VW - 44, 16, 12, '#cfe9ff', 'right');
    text('SCORE', VW - 44, 29, 8, 'rgba(140,180,205,0.7)', 'right');

    // combo
    if (player.comboHits >= 3) {
      const k = clamp(player.comboTimer / 2.6, 0, 1);
      const scale = 1 + Math.min(player.comboHits, 30) * 0.012;
      ctx.save();
      ctx.translate(VW / 2, 64);
      ctx.scale(scale, scale);
      text('x' + player.comboHits, 0, 0, 24, player.comboHits > 12 ? '#ffe08a' : '#9fe6ff');
      text('COMBO', 0, 18, 9, 'rgba(160,210,235,0.85)');
      ctx.restore();
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#4fd6ff';
      ctx.fillRect(VW / 2 - 30, 80, 60 * k, 2);
      ctx.globalAlpha = 1;
    }

    // boss bar
    if (world.boss && !world.boss.dead) {
      const b = world.boss;
      const w = 380, x = (VW - w) / 2, y = 46;
      ctx.globalAlpha = 0.6; ctx.fillStyle = '#05070f';
      roundRect(x - 2, y - 2, w + 4, 14, 3); ctx.fill();
      ctx.globalAlpha = 1;
      const k = clamp(b.hp / b.maxHp, 0, 1);
      const g2 = ctx.createLinearGradient(x, 0, x + w, 0);
      if (b.phase === 2) { g2.addColorStop(0, '#ff3b3b'); g2.addColorStop(1, '#ffb347'); }
      else { g2.addColorStop(0, '#ffb347'); g2.addColorStop(1, '#ffe08a'); }
      ctx.fillStyle = g2;
      roundRect(x, y, w * k, 10, 2); ctx.fill();
      text(b.name, VW / 2, y - 9, 10, '#ffe0a8');
    }

    // tutorial hints
    if (world.tutorial > 0) {
      ctx.globalAlpha = clamp(world.tutorial / 1.5, 0, 1);
      text('حرّك بالجويستيك شمال الشاشة · اضرب بالزراير يمين', VW / 2, VH - 14, 10, 'rgba(200,230,245,0.9)');
      ctx.globalAlpha = 1;
    }

    // banner
    if (world.bannerT > 0) {
      const k = clamp(world.bannerT / 0.6, 0, 1);
      ctx.globalAlpha = k;
      text(world.banner, VW / 2, VH * 0.42, 26, '#dff4ff');
      if (world.bannerSub) text(world.bannerSub, VW / 2, VH * 0.42 + 24, 10, 'rgba(150,195,225,0.8)');
      ctx.globalAlpha = 1;
    }

    // pause button
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#071420';
    ctx.beginPath(); ctx.arc(VW - 20, 58, 13, 0, 7); ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#9fe6ff';
    ctx.fillRect(VW - 24, 52, 3, 12);
    ctx.fillRect(VW - 18, 52, 3, 12);
    ctx.globalAlpha = 1;
    Input.buttons = CONTROLS.concat([{ id: 'pause', x: VW - 20, y: 58, r: 13 }]);
  },

  menuButton(id, label, cx, y, w, h, primary) {
    const down = Input.taps.some(t => t.x >= cx - w / 2 && t.x <= cx + w / 2 && t.y >= y && t.y <= y + h);
    ctx.globalAlpha = down ? 0.9 : 0.78;
    ctx.fillStyle = primary ? 'rgba(20,70,95,0.9)' : 'rgba(10,20,34,0.85)';
    roundRect(cx - w / 2, y, w, h, 5); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = primary ? '#6fdcff' : 'rgba(90,140,175,0.75)';
    ctx.lineWidth = primary ? 2 : 1.4;
    roundRect(cx - w / 2, y, w, h, 5); ctx.stroke();
    text(label, cx, y + h / 2, primary ? 15 : 13, primary ? '#dff6ff' : '#a9cfe4');
    this.buttons.push({ id, x: cx - w / 2, y, w, h });
  },

  drawTitle(hasSave, muted) {
    this.buttons = [];
    // backdrop
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#0a1526'); g.addColorStop(0.6, '#060a14'); g.addColorStop(1, '#0b0f1c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    // moon glow
    drawGlow(GLOW.cyan, VW * 0.72, 96, 300, 0.16);
    drawGlow(GLOW.violet, VW * 0.2, 300, 260, 0.10);

    // hero silhouette
    const t = performance.now() / 1000;
    drawGlow(GLOW.cyan, VW * 0.22, 300, 190, 0.22);
    drawAnim('hero_idle', Math.floor(t * 8) % ASSETS.hero_idle.n, VW * 0.21, 336, 1, 2.5, 1.8, 0);

    text('SHADOW BLADE', VW * 0.60, 92, 40, '#e8fbff');
    text('ظل السيف', VW * 0.60, 128, 22, '#7fe3ff');
    text('هاك اند سلاش · موبايل', VW * 0.60, 152, 10, 'rgba(150,195,225,0.8)');

    this.menuButton('new', 'لعبة جديدة', VW * 0.60, 182, 200, 38, true);
    this.menuButton('continue', hasSave ? 'متابعة' : 'متابعة (مفيش حفظ)', VW * 0.60, 228, 200, 34, false);
    this.menuButton('help', 'التحكم', VW * 0.60, 268, 96, 30, false);
    this.menuButton('sound', muted ? 'الصوت: مقفول' : 'الصوت: شغال', VW * 0.60, 304, 96, 30, false);
    text('افتحها على الموبايل بالعرض · الصوت شغال', VW / 2, VH - 12, 9, 'rgba(120,160,190,0.7)');
  },

  drawPause() {
    this.buttons = [];
    ctx.fillStyle = 'rgba(3,6,12,0.78)'; ctx.fillRect(0, 0, VW, VH);
    text('توقف', VW / 2, 90, 34, '#dff4ff');
    this.menuButton('resume', 'كمّل', VW / 2, 140, 220, 40, true);
    this.menuButton('restart', 'من جديد', VW / 2, 190, 220, 34, false);
    this.menuButton('menu', 'القائمة الرئيسية', VW / 2, 232, 220, 34, false);
  },

  drawDead(world) {
    this.buttons = [];
    ctx.fillStyle = 'rgba(30,2,6,0.72)'; ctx.fillRect(0, 0, VW, VH);
    drawGlow(GLOW.red, VW / 2, 110, 320, 0.20);
    text('مُت', VW / 2, 92, 44, '#ff7b88');
    text('الموجة ' + (world.waveIndex + 1) + ' · ' + world.kills + ' قتيل · ' + world.score + ' نقطة', VW / 2, 132, 11, 'rgba(255,200,205,0.85)');
    this.menuButton('retry', 'حاول تاني', VW / 2, 170, 220, 40, true);
    this.menuButton('menu', 'القائمة', VW / 2, 220, 220, 34, false);
  },

  drawVictory(world, stats) {
    this.buttons = [];
    ctx.fillStyle = 'rgba(4,14,22,0.80)'; ctx.fillRect(0, 0, VW, VH);
    drawGlow(GLOW.gold, VW / 2, 100, 340, 0.22);
    text('انتصار', VW / 2, 84, 40, '#ffe08a');
    text('الحارس الساقط اتهزم', VW / 2, 118, 12, 'rgba(255,230,180,0.9)');
    text('الوقت ' + stats.time + '  ·  قتلى ' + world.kills + '  ·  أعلى كومبو ' + world.bestCombo, VW / 2, 146, 10, 'rgba(220,235,245,0.85)');
    text('النقاط ' + world.score, VW / 2, 166, 16, '#ffffff');
    this.menuButton('new', 'من جديد', VW / 2, 196, 220, 40, true);
    this.menuButton('menu', 'القائمة', VW / 2, 244, 220, 34, false);
  },

  drawHelp() {
    this.buttons = [];
    ctx.fillStyle = 'rgba(3,8,14,0.92)'; ctx.fillRect(0, 0, VW, VH);
    text('التحكم', VW / 2, 34, 22, '#9fe6ff');
    const rows = [
      ['الجويستيك (شمال)', 'حركة · ميل كامل = جري'],
      ['ضربة', 'كومبو ٣ ضربات'],
      ['ثقيل', 'ضربة تقيلة بتطيّر العدو'],
      ['تفادي', 'داش بفترة مناعة'],
      ['قفز', 'تخطي الموجات الأرضية'],
      ['مهارة', 'عاصفة الظل — ضرر حواليك']
    ];
    let y = 74;
    for (const r of rows) {
      text(r[0], VW / 2 + 90, y, 12, '#cfe9ff', 'right');
      text(r[1], VW / 2 + 100, y, 10, 'rgba(160,200,225,0.85)', 'left');
      y += 28;
    }
    text('كيبورد: A/D حركة · SPACE قفز · J ضربة · K ثقيل · L تفادي · U مهارة', VW / 2, y + 12, 9, 'rgba(130,175,205,0.8)');
    this.menuButton('back', 'رجوع', VW / 2, VH - 52, 160, 34, true);
  }
};

'use strict';

/* ============================================================
   Game loop, states, save/load
   ============================================================ */

const darkCanvas = document.createElement('canvas');
darkCanvas.width = VW; darkCanvas.height = VH;
const dctx = darkCanvas.getContext('2d');
const nameInput = document.getElementById('nameInput');

const Game = {
  state: 'loading',
  world: null,
  player: null,
  settings: { muted: false },
  startTime: 0,
  elapsed: 0,
  fps: 0, frames: 0, fpsT: 0,
  pauseGuard: 0,
  coinsEarned: 0,

  init() {
    fitCanvas();
    try { this.settings = Object.assign({ muted: false }, JSON.parse(localStorage.getItem('shadowblade.settings.v1') || '{}')); } catch (e) { }
    AudioSys.setMuted(this.settings.muted);
    Meta.load();
    applyAudioSettings();
    applyQuality();
    this.world = new World();
    this.player = new Player(100, 300);
    this.world.player = this.player;
    loadImages(() => {
      this.state = Meta.data.profiles.length ? 'profiles' : 'profiles';
    });
    if (nameInput) {
      nameInput.addEventListener('input', () => { Screens.nameBuf = nameInput.value.slice(0, 12); });
    }
  },

  saveSettings() {
    try { localStorage.setItem('shadowblade.settings.v1', JSON.stringify(this.settings)); } catch (e) { }
  },

  startStage(stageIndex) {
    AudioSys.init();
    const p = Meta.profile;
    this.player.reset(100, 300, true);
    this.world = new World();
    this.world.player = this.player;
    this.world.score = 0;
    this.world.coinsEarned = 0;
    this.world.reset(stageIndex, 0, this.player);
    this.startTime = performance.now();
    this.elapsed = 0;
    this.pauseGuard = 3;
    this.state = 'playing';
    AudioSys.playMusic('music_ambient');
  },

  finishStage(won) {
    const p = Meta.profile;
    const w = this.world;
    const earned = w.coinsEarned || 0;
    this.coinsEarned = earned;
    if (p) {
      Meta.addCoins(earned);
      p.bestScore = Math.max(p.bestScore || 0, w.score);
      p.kills = (p.kills || 0) + w.kills;
      p.playtime = (p.playtime || 0) + Math.round(this.elapsed);
      if (won) Meta.unlockStage(w.stageIndex);
      Meta.save();
    }
    this.won = won;
    this.state = 'result';
  },

  update(dt) {
    const taps = Input.taps;

    if (this.state === 'profiles') {
      const a = Screens.hit(taps);
      if (a && a.startsWith('pick:')) { Meta.selectProfile(+a.split(':')[1]); this.state = 'menu'; }
      else if (a && a.startsWith('av:')) { Screens.avatarPick = +a.split(':')[1]; }
      else if (a === 'name') { if (nameInput) { nameInput.value = Screens.nameBuf; nameInput.focus(); } Screens.editingName = true; }
      else if (a === 'create') {
        const nm = (nameInput && nameInput.value) || Screens.nameBuf || 'ALPHA';
        Meta.newProfile(nm.trim() || 'ALPHA', Screens.avatarPick);
        if (nameInput) nameInput.blur();
        Screens.editingName = false; Screens.nameBuf = '';
        this.state = 'menu';
      }
      return;
    }

    if (this.state === 'menu') {
      const a = Screens.hit(taps);
      if (a === 'start') this.state = 'stages';
      else if (a === 'continue') this.state = 'stages';
      else if (a === 'settings') this.state = 'settings';
      else if (a === 'shop') this.state = 'shop';
      else if (a === 'exit') this.state = 'profiles';
      return;
    }

    if (this.state === 'settings') {
      const a = Screens.hit(taps);
      const st = Meta.data.settings;
      if (a === 'back' || a === 'save') { Meta.save(); this.state = 'menu'; }
      else if (a === 'dec:sfx') { st.sfx = Math.max(0, +(st.sfx - 0.1).toFixed(2)); applyAudioSettings(); }
      else if (a === 'inc:sfx') { st.sfx = Math.min(1, +(st.sfx + 0.1).toFixed(2)); applyAudioSettings(); }
      else if (a === 'dec:music') { st.music = Math.max(0, +(st.music - 0.1).toFixed(2)); applyAudioSettings(); }
      else if (a === 'inc:music') { st.music = Math.min(1, +(st.music + 0.1).toFixed(2)); applyAudioSettings(); }
      else if (a === 'q:low' || a === 'q:high') { st.quality = a === 'q:low' ? 'low' : 'high'; applyQuality(); Meta.save(); }
      else if (a === 'lang:ar') { st.lang = 'ar'; Meta.save(); }
      else if (a === 'lang:en') { st.lang = 'en'; Meta.save(); }
      return;
    }

    if (this.state === 'chars') {
      const a = Screens.hit(taps);
      if (a === 'back') this.state = 'menu';
      else if (a && a.startsWith('char:')) {
        const id = a.split(':')[1], p = Meta.profile;
        if (p.ownedChars.includes(id)) Meta.equipChar(id);
        else if (Meta.buyChar(id)) AudioSys.play('sfx_switch', 0.7, 1.3);
        else AudioSys.play('sfx_hurt', 0.35, 1.4);
      }
      return;
    }

    if (this.state === 'stages') {
      const a = Screens.hit(taps);
      if (a && a.startsWith('stage:')) this.startStage(+a.split(':')[1]);
      else if (a === 'back') this.state = 'menu';
      return;
    }

    if (this.state === 'shop') {
      const a = Screens.hit(taps);
      if (a === 'back') this.state = 'menu';
      else if (a === 'tab:weapons' || a === 'tab:chars' || a === 'tab:clothes') Screens.shopTab = a.split(':')[1];
      else if (a && a.startsWith('buy:')) {
        const parts = a.split(':');
        const tab = parts[1], id = parts[2], p = Meta.profile;
        if (tab === 'weapons') {
          if (p.ownedWeapons.includes(id)) Meta.equipWeapon(id);
          else if (Meta.buyWeapon(id)) AudioSys.play('sfx_switch', 0.7, 1.3);
          else AudioSys.play('sfx_hurt', 0.35, 1.4);
        } else if (tab === 'chars') {
          if (p.ownedChars.includes(id)) Meta.equipChar(id);
          else if (Meta.buyChar(id)) AudioSys.play('sfx_switch', 0.7, 1.3);
          else AudioSys.play('sfx_hurt', 0.35, 1.4);
        } else {
          if (p.ownedClothes.includes(id)) Meta.equipCloak(id);
          else if (Meta.buyCloak(id)) AudioSys.play('sfx_switch', 0.7, 1.3);
          else AudioSys.play('sfx_hurt', 0.35, 1.4);
        }
      }
      return;
    }

    if (this.state === 'help') {
      if ((Screens.hit(taps) || UI.hit(taps)) === 'back') this.state = 'menu';
      return;
    }

    if (this.state === 'result') {
      const a = Screens.hit(taps);
      if (a === 'continue') {
        if (this.won) {
          const next = Math.min(STAGES.length - 1, this.world.stageIndex + 1);
          this.startStage(next);
        } else this.startStage(this.world.stageIndex);
      } else if (a === 'stages') this.state = 'stages';
      else if (a === 'menu') this.state = 'menu';
      return;
    }

    if (this.state === 'playing') {
      this.elapsed += dt;
      this.player.update(dt, this.world);
      this.world.update(dt);
      cam.update(dt, this.player.x, this.world.width);
      FX.update(dt);
      this.world.bestCombo = Math.max(this.world.bestCombo, this.player.comboHits);

      if (this.pauseGuard > 0) this.pauseGuard--;
      if (Input.hit('pause') && this.pauseGuard <= 0) {
        this.state = 'paused'; this.pauseGuard = 3;
        AudioSys.play('sfx_switch', 0.4, 1.1); return;
      }
      if (this.player.dead && this.player.deadT > 1.25) { this.finishStage(false); return; }
      if (this.world.finished && (!this.world.boss || this.world.boss.deathT > 1.8)) { this.finishStage(true); return; }
      return;
    }

    if (this.state === 'paused') {
      if (this.pauseGuard > 0) this.pauseGuard--;
      const a = Screens.hit(taps) || UI.hit(taps);
      if (a === 'resume' || (Input.hit('pause') && this.pauseGuard <= 0)) { this.state = 'playing'; this.pauseGuard = 3; }
      else if (a === 'restart') this.startStage(this.world.stageIndex);
      else if (a === 'menu') this.state = 'menu';
    }
  },

  renderDarkness() {
    if (!this.player || this.state !== 'playing') return;
    const px = this.player.x - cam.x, py = this.player.centerY;
    dctx.clearRect(0, 0, VW, VH);
    dctx.globalCompositeOperation = 'source-over';
    dctx.fillStyle = 'rgba(3,6,14,0.38)';
    dctx.fillRect(0, 0, VW, VH);
    dctx.globalCompositeOperation = 'destination-out';
    const g = dctx.createRadialGradient(px, py, 40, px, py, 240);
    g.addColorStop(0, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.fillRect(0, 0, VW, VH);
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(darkCanvas, 0, 0);
  },

  render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    if (this.state === 'loading') {
      ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, VW, VH);
      text('SHADOW BLADE', VW / 2, VH / 2 - 10, 26, '#9fe6ff');
      text('...تحميل', VW / 2, VH / 2 + 22, 12, 'rgba(150,195,225,0.8)');
      return;
    }
    if (this.state === 'profiles') { Screens.drawProfiles(); return; }
    if (this.state === 'menu') { Screens.drawMenu(); return; }
    if (this.state === 'stages') { Screens.drawStages(); return; }
    if (this.state === 'shop') { Screens.drawShop(); return; }
    if (this.state === 'settings') { Screens.drawSettings(); return; }
    if (this.state === 'chars') { Screens.drawChars(); return; }
    if (this.state === 'help') { UI.drawHelp(); return; }

    ctx.save();
    ctx.translate(Math.round(cam.sx), Math.round(cam.sy));
    this.world.draw();
    FX.draw();
    ctx.restore();

    this.renderDarkness();

    ctx.globalAlpha = 0.35;
    const vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.45, VW / 2, VH / 2, VH * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
    ctx.globalAlpha = 1;

    if (this.state === 'playing' || this.state === 'paused' || this.state === 'result') {
      UI.drawTouchControls(this.player, this.world);
      UI.drawHUD(this.player, this.world);
    }
    if (this.state === 'paused') Screens.drawPause(this.world, this.player);
    if (this.state === 'result') Screens.drawResult(this.won, this.world, this.coinsEarned);
  }
};

let lastT = 0;
function frame(now) {
  if (!lastT) lastT = now;
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.05) dt = 0.05;

  Game.frames++; Game.fpsT += dt;
  if (Game.fpsT >= 0.5) { Game.fps = Math.round(Game.frames / Game.fpsT); Game.frames = 0; Game.fpsT = 0; }

  updateAxes();

  if (Time.hitstop > 0) {
    Time.hitstop -= dt;
    Game.render();
    requestAnimationFrame(frame);
    return;
  }
  Game.update(dt);
  Game.render();
  Input.resetFrame();
  requestAnimationFrame(frame);
}

window.Game = Game;
function applyAudioSettings() {
  const st = Meta.data.settings || {};
  AudioSys.sfxVol = st.sfx == null ? 0.55 : st.sfx;
  AudioSys.musicVol = st.music == null ? 0.30 : st.music;
  if (AudioSys.musicGain) AudioSys.musicGain.gain.value = AudioSys.muted ? 0 : AudioSys.musicVol;
}
function applyQuality() {
  const low = (Meta.data.settings || {}).quality === 'low';
  FX.lowQuality = low;
  if (low && FX.parts.length > 90) FX.parts.length = 90;
}

window.__sb = {
  get state() { return Game.state; },
  get fps() { return Game.fps; },
  get hp() { return Game.player ? Game.player.hp : 0; },
  get energy() { return Game.player ? Math.round(Game.player.energy) : 0; },
  get combo() { return Game.player ? Game.player.comboHits : 0; },
  get wave() { return Game.world ? Game.world.waveIndex : -1; },
  get enemies() { return Game.world ? Game.world.enemies.filter(e => !e.dead).length : 0; },
  get bossHp() { return Game.world && Game.world.boss ? Game.world.boss.hp : -1; },
  get bossPhase() { return Game.world && Game.world.boss ? Game.world.boss.phase : -1; },
  get score() { return Game.world ? Game.world.score : 0; },
  get px() { return Game.player ? Game.player.x : 0; },
  get coins() { return Meta.profile ? Meta.profile.coins : -1; },
  get stage() { return Game.world ? Game.world.stageIndex : -1; },
  go: (st) => { Game.state = st; },
  addCoins2: (n) => Meta.addCoins(n),
  start: (i) => Game.startStage(i || 0),
  boss: () => Game.startStage(0),
  god: () => { Game.player.maxHp = 9999; Game.player.hp = 9999; },
  addCoins: (n) => Meta.addCoins(n),
  killAll: () => { for (const e of Game.world.enemies) if (!e.dead) e.takeDamage(999, 1, 0, Game.player, Game.world); },
  press: (id) => { Input.press(id); },
  hurt: (n) => Game.player.takeDamage(n || 10, Game.player.x + 40, Game.world),
  teleport: (x) => { Game.player.x = x; }
};

Game.init();
requestAnimationFrame(frame);

