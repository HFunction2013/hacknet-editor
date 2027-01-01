'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const HN = require('./helpers.js');

const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

/* ------------------------------------------------------------- xml.js -- */

test('xml: parses attributes, entities, comments and nested elements', () => {
  const doc = HN.xml.parse(`<?xml version="1.0"?>\n<!-- top -->\n<root a="1" b='x &amp; y'>text &lt;tag&gt; <child c="&#65;"/></root>`);
  assert.equal(doc.decl, '<?xml version="1.0"?>');
  assert.equal(doc.root.name, 'root');
  assert.equal(HN.xml.attr(doc.root, 'b'), 'x & y');
  assert.equal(doc.children[0].type, 'comment');
  assert.equal(doc.root.children[0].type, 'text');
  const childEl = HN.xml.child(doc.root, 'child');
  assert.equal(HN.xml.attr(childEl, 'c'), 'A');
  assert.match(HN.xml.textOf(doc.root), /text <tag> /);
});

test('xml: serialize round-trips and escapes text/attributes', () => {
  const doc = HN.xml.parse(`<?xml version="1.0"?><a x="1 &amp; 2">1 &lt; 2 &amp;&amp; 3 &gt; 2<![CDATA[<raw>]]></a>`);
  const out = HN.xml.serialize(doc);
  const again = HN.xml.parse(out);
  assert.equal(HN.xml.attr(again.root, 'x'), '1 & 2');
  assert.match(HN.xml.textOf(again.root), /1 < 2 && 3 > 2<raw>/);
});

test('xml: reports errors with line numbers', () => {
  assert.throws(() => HN.xml.parse('<a>\n<b>\n</a>'), (e) => e.name === 'XmlError' && e.line === 3);
  assert.throws(() => HN.xml.parse('<a><b></a>'), /Mismatched/);
  assert.throws(() => HN.xml.parse('<a x="1>'), /Unterminated/);
});

test('xml: pretty printer keeps text-only elements inline and indents blocks', () => {
  const doc = HN.xml.parse('<r><a x="1"><b>hi</b><c/></a></r>');
  const out = HN.xml.pretty(doc);
  assert.match(out, /<b>hi<\/b>\n\s+<c\/>/);
  // Re-parsing the pretty output must yield the same semantic content.
  const norm = (d) => JSON.stringify(HN.xml.children(d.root).map(clean), (k, v) => (k === 'line' ? undefined : v));
  const clean = (n) => n.type === 'element'
    ? { t: n.name, a: n.attrs, c: n.children.filter((c) => !(c.type === 'text' && !c.value.trim())).map(clean) }
    : { t: n.type, v: n.value };
  assert.equal(norm(HN.xml.parse(out)), norm(doc));
});

test('xml: helpers find/findAll/setText/clone', () => {
  const doc = HN.xml.parse('<r><x><goal type="a"/><goal type="b"/></x></r>');
  assert.equal(HN.xml.findAll(doc.root, 'goal').length, 2);
  const g = HN.xml.find(doc.root, 'goal');
  HN.xml.setAttr(g, 'type', 'z');
  assert.equal(HN.xml.attr(g, 'type'), 'z');
  HN.xml.setText(g, 'hello');
  assert.equal(HN.xml.textOf(g), 'hello');
  const c = HN.xml.clone(g);
  HN.xml.setText(c, 'clone');
  assert.equal(HN.xml.textOf(g), 'hello');
});

/* ------------------------------------------------------- sanitize.js -- */

test('sanitize: filter/defilter are inverse and match game tokens', () => {
  const raw = `a & b \\ c [d] <e> "f" 'g'`;
  const filtered = HN.sanitize.filter(raw);
  assert.equal(filtered, 'a |##AMP##| b |##BS##| c |##LSB##|d|##RSB##| |##LAB##|e|##RAB##| |##QOT##|f|##QOT##| |##SIQ##|g|##SIQ##|');
  assert.equal(HN.sanitize.defilter(filtered), raw);
  assert.ok(HN.sanitize.hasTokens(filtered));
  assert.ok(!HN.sanitize.hasTokens(raw));
});

/* ------------------------------------------------------------ dec.js -- */

test('dec: .NET Framework string hash vectors', () => {
  assert.equal(HN.dec.passcodeOf(''), 5886);
  assert.equal(HN.dec.passcodeOf('password'), 7922);
  assert.equal(HN.dec.dotnetHash(''), 0x2d2816fe | 0);
});

test('dec: decrypts a real in-game DEC blob without the password', () => {
  const blob = fixture('sample_dec.txt');
  assert.ok(HN.dec.isDec(blob));
  const res = HN.dec.decryptAuto(blob);
  assert.equal(res.ok, true);
  assert.equal(res.header, 'EnTech(tm) Repository Backup');
  assert.equal(res.ip, '156.151.59.35');
  assert.equal(res.marker, 'ENCODED');
  assert.ok(res.content.length > 400);
  assert.ok(HN.dec.printableRatio(res.content) > 0.99);
  assert.equal(res.passcode, HN.dec.extractPasscode(blob));
});

test('dec: encrypt -> decrypt round trip with and without password/extension', () => {
  const body = 'Secret payload\nwith two lines';
  const blob = HN.dec.encrypt(body, { header: 'My Header', ip: '1.2.3.4', pass: 'hunter2', extension: '.txt' });
  const ok = HN.dec.decrypt(blob, 'hunter2');
  assert.equal(ok.ok, true);
  assert.equal(ok.content, body);
  assert.equal(ok.header, 'My Header');
  assert.equal(ok.extension, '.txt');
  assert.equal(HN.dec.decrypt(blob, 'wrong').ok, false);
  const auto = HN.dec.decryptAuto(blob);
  assert.equal(auto.content, body);
  assert.deepEqual(HN.dec.recoverPassword(blob, ['nope', 'hunter2', 'x']), ['hunter2']);

  const easy = HN.dec.encrypt('no pass', { header: 'H', ip: '5.6.7.8' });
  assert.equal(HN.dec.decrypt(easy, '').ok, true);
  assert.equal(HN.dec.decryptAuto(easy).content, 'no pass');
});

/* ------------------------------------------------------- model/save -- */

test('model: parses the mini save fixture', () => {
  const doc = HN.xml.parse(fixture('mini_save.xml'));
  assert.equal(HN.model.detectDocType(doc), 'save');
  const save = HN.model.parseSave(doc);
  assert.equal(save.username, 'tester');
  assert.equal(save.computers.length, 4);
  assert.deepEqual(save.flags, ['startVer:v5.069', 'storyFlag']);
  assert.deepEqual(save.visible, [0, 1, 2]);
  const player = save.byId.playerComp;
  assert.equal(player.spec, 'player');
  assert.equal(HN.model.nodeTypeLabel(player), '玩家电脑');
  assert.deepEqual(player.links, [1, 2]);
  assert.equal(player.users[0].pass, 'hunter2');
  assert.equal(player.users[0].known, true);
  assert.deepEqual(player.ports, [80, 25, 21, 22]);
  // file paths are resolved recursively
  const notes = player.files.find((f) => f.name === 'notes.txt');
  assert.equal(notes.folderPath, 'home');
  const archive = save.byId.prometheus.files.find((f) => f.name === 'readme');
  assert.equal(archive.folderPath, 'home/Archive');
  assert.match(HN.sanitize.defilter(HN.xml.textOf(archive.el)), /"quoted" line and \[brackets\]/);
  assert.equal(save.byId.jmail.daemons[0].tag, 'MailServer');
  assert.equal(save.byId.prometheus.daemons[1].label, 'Web server');
  assert.equal(save.factions.length, 3);
  assert.equal(save.currentFaction, 'entropy');
  assert.equal(save.other.music, 'Music\\Revolve');
  assert.equal(save.mission.email.sender, 'Bit');
  assert.equal(save.branchMissions.length, 1);
  assert.equal(save.branchMissions[0].end.name, 'addFlags:branchFlag');
});

test('model: cheat helpers mutate the save DOM', () => {
  const doc = HN.xml.parse(fixture('mini_save.xml'));
  const save = HN.model.parseSave(doc);
  HN.model.cheats.revealAll(save);
  HN.model.cheats.knowAllAccounts(save);
  HN.model.cheats.disableTraces(save);
  HN.model.cheats.openAllPorts(save);
  HN.model.cheats.noAutoAdmin(save);
  HN.model.cheats.setAdminPassword(save, 'newpass');
  const save2 = HN.model.parseSave(HN.xml.parse(HN.xml.serialize(doc)));
  assert.equal(save2.visible.length, 4);
  assert.ok(save2.computers.every((c) => c.users.every((u) => u.known)));
  assert.ok(save2.computers.every((c) => c.traceTime === -1));
  assert.ok(save2.computers.every((c) => c.ports.length === 10));
  assert.ok(save2.computers.every((c) => c.adminType === 'none'));
  assert.ok(save2.computers.every((c) => c.users.find((u) => u.isAdmin).pass === 'newpass'));
  HN.model.cheats.removeFirewalls(save);
  const save3 = HN.model.parseSave(HN.xml.parse(HN.xml.serialize(doc)));
  assert.equal(save3.computers.filter((c) => c.fwEl).length, 0);
});

test('model: removeNode removes an element from the tree', () => {
  const doc = HN.xml.parse(fixture('mini_save.xml'));
  const save = HN.model.parseSave(doc);
  const target = save.computers[3].el;
  assert.equal(HN.model.removeNode(target, doc.root), true);
  assert.equal(HN.xml.children(save.networkEl, 'computer').length, 3);
});

/* ----------------------------------------------------------- mission -- */

test('model: mission parsing extracts attachments, functions and canonical order', () => {
  const doc = HN.xml.parse(fixture('mini_mission.xml'));
  assert.equal(HN.model.detectDocType(doc), 'mission');
  const m = HN.model.parseMission(doc.root);
  assert.equal(m.id, 'miniMission');
  assert.equal(m.ordered, true);
  assert.equal(m.goals.length, 3);
  assert.equal(m.email.sender, 'CSEC');
  assert.equal(m.email.attachments.length, 3);
  assert.equal(m.email.attachments[0].tag, 'note');
  assert.equal(m.email.attachments[1].comp, 'prometheus');
  assert.equal(m.next.target, 'NONE');
  assert.equal(m.branches[0].path, 'Missions/BranchOnly.xml');
  assert.equal(m.start.name, 'setFaction:entropy');
  assert.equal(m.end.name, 'addRank');
});

/* ------------------------------------------------------------ search -- */

test('search: semantic and generic hits in save fixture', () => {
  const doc = HN.xml.parse(fixture('mini_save.xml'));
  const save = HN.model.parseSave(doc);
  const byIp = HN.search.searchDoc(doc, 'save', '74.125.237.119');
  assert.ok(byIp.some((r) => r.kind === 'node' && /JMail/.test(r.title)));
  const byPass = HN.search.searchDoc(doc, 'save', 'bobpass');
  assert.ok(byPass.some((r) => r.kind === 'user' && /bob/.test(r.title)));
  const byFile = HN.search.searchDoc(doc, 'save', 'markup');
  assert.ok(byFile.some((r) => r.kind === 'file-content' && /notes\.txt/.test(r.title)));
  const byFlag = HN.search.searchDoc(doc, 'save', 'storyFlag');
  assert.ok(byFlag.some((r) => r.kind === 'flag'));
  const re = HN.search.searchDoc(doc, 'save', '^(admin|bob)$', { regex: true, semanticOnly: true });
  assert.ok(re.some((r) => r.kind === 'user'));
  const none = HN.search.searchDoc(doc, 'save', 'zzzz-nothing');
  assert.equal(none.length, 0);
  void save;
});

/* ---------------------------------------------------------- validate -- */

test('validate: mini save has no errors and catches injected problems', () => {
  const doc = HN.xml.parse(fixture('mini_save.xml'));
  const issues = HN.validate.validateDoc(doc, 'save');
  const errors = issues.filter((i) => i.level === 'error');
  assert.deepEqual(errors.map((e) => e.msg), []);
  // broken link index + duplicate id + bad user type
  const save = HN.model.parseSave(doc);
  HN.xml.setText(save.computers[0].linksEl, '1 99');
  HN.xml.setAttr(save.computers[1].el, 'id', 'playerComp');
  HN.xml.setAttr(save.computers[1].users[0].el, 'type', '9');
  const issues2 = HN.validate.validateDoc(HN.xml.parse(HN.xml.serialize(doc)), 'save');
  assert.ok(issues2.some((i) => i.level === 'error' && /索引 99/.test(i.msg)));
  assert.ok(issues2.some((i) => i.level === 'error' && /id 重复/.test(i.msg)));
  assert.ok(issues2.some((i) => i.level === 'warn' && /用户 type/.test(i.msg)));
});

test('validate: mission order and required fields', () => {
  const good = `<?xml version="1.0"?><mission id="m1" activeCheck="true" shouldIgnoreSenderVerification="false">
  <goals><goal type="getadmin" target="prometheus"/><goal type="filechange" target="prometheus" file="a.txt" path="home" keyword="x"/></goals>
  <missionStart val="7" suppress="true">changeSong</missionStart>
  <missionEnd val="1">addRank</missionEnd>
  <nextMission IsSilent="false">NONE</nextMission>
  <branchMissions><branch>Missions/Branch.xml</branch></branchMissions>
  <posting title="T" reqs="" requiredRank="1">Body</posting>
  <email><sender>Bit</sender><subject>S</subject><body>B</body><attachments><note title="n">t</note><link comp="prometheus"/><account comp="prometheus" user="u" pass="p"/></attachments></email>
</mission>`;
  const doc = HN.xml.parse(good);
  assert.equal(HN.model.detectDocType(doc), 'mission');
  const m = HN.model.parseMission(doc.root);
  assert.equal(m.ordered, true);
  assert.equal(m.goals.length, 2);
  assert.equal(m.start.name, 'changeSong');
  assert.equal(m.email.attachments.length, 3);
  const issues = HN.validate.validateDoc(doc, 'mission');
  assert.deepEqual(issues.filter((i) => i.level === 'error').map((i) => i.msg), []);

  const bad = HN.xml.parse(`<mission id="m2"><goals><goal type="filedeletion" target="x"/><goal type="nope"/></goals><email><sender>Bit</sender></email><nextMission>NONE</nextMission><missionStart val="abc">bogusFunc</missionStart></mission>`);
  const m2 = HN.model.parseMission(bad.root);
  assert.equal(m2.ordered, false);
  const issues2 = HN.validate.validateDoc(bad, 'mission');
  assert.ok(issues2.some((i) => i.level === 'error' && /顺序/.test(i.msg)));
  assert.ok(issues2.some((i) => i.level === 'error' && /缺少必填属性 file/.test(i.msg)));
  assert.ok(issues2.some((i) => i.level === 'warn' && /未知 goal type/.test(i.msg)));
  assert.ok(issues2.some((i) => i.level === 'warn' && /未知任务函数/.test(i.msg)));
  assert.ok(issues2.some((i) => i.level === 'warn' && /attachments/.test(i.msg)));
});

/* ------------------------------------------------------------- graph -- */

test('graph: mission graph resolves next/branch edges and flags missing files', () => {
  const mk = (key, rel, next, branches) => {
    const doc = HN.xml.parse(`<mission id="${key}"><goals/><nextMission>${next}</nextMission><branchMissions>${(branches || []).map((b) => `<branch>${b}</branch>`).join('')}</branchMissions><email><sender>s</sender></email></mission>`);
    return { key, path: rel, mission: HN.model.parseMission(doc.root) };
  };
  const items = [
    mk('a', 'Missions/Intro.xml', 'Missions/Second.xml', ['Missions/Branch.xml']),
    mk('b', 'Missions/Second.xml', 'NONE'),
    mk('c', 'Missions/Branch.xml', 'Missions/Ghost.xml')
  ];
  const g = HN.model.buildMissionGraph(items);
  assert.equal(g.nodes.length, 4); // Ghost.xml is referenced but missing
  const eNext = g.edges.find((e) => e.from === 'missions/intro.xml' && e.kind === 'next');
  assert.equal(eNext.to, 'missions/second.xml');
  assert.equal(eNext.missing, false);
  const eBranch = g.edges.find((e) => e.kind === 'branch' && e.from === 'missions/intro.xml');
  assert.equal(eBranch.to, 'missions/branch.xml');
  const missing = g.edges.find((e) => e.missing);
  assert.equal(missing.raw, 'Missions/Ghost.xml');
  const layout = HN.graph.missionLayout(g);
  assert.equal(layout.positions['missions/intro.xml'].level, 0);
  assert.equal(layout.positions['missions/second.xml'].level, 1);
  assert.equal(layout.positions['missions/branch.xml'].level, 1);
  const issues = HN.validate.validateMissionGraph(g);
  assert.ok(issues.some((i) => /Ghost\.xml/.test(i.msg)));
  assert.equal(HN.graph.findCycles(g).length, 0);
});

/* ---------------------------------------------------------- snippets -- */

test('snippets: generated documents parse and validate cleanly', () => {
  const mission = HN.xml.parse(HN.snippets.newMission('m1'));
  assert.deepEqual(HN.validate.validateDoc(mission, 'mission').filter((i) => i.level === 'error'), []);
  const computer = HN.xml.parse(HN.snippets.newComputer('c1'));
  assert.equal(HN.model.detectDocType(computer), 'computer');
  assert.deepEqual(HN.validate.validateDoc(computer, 'computer').filter((i) => i.level === 'error'), []);
  const faction = HN.xml.parse(HN.snippets.newFaction('f1'));
  assert.equal(HN.model.detectDocType(faction), 'faction');
  assert.deepEqual(HN.validate.validateDoc(faction, 'faction').filter((i) => i.level === 'error'), []);
  const actions = HN.xml.parse(HN.snippets.newConditionalActions());
  assert.equal(HN.model.detectDocType(actions), 'actions');
  assert.deepEqual(HN.validate.validateDoc(actions, 'actions').filter((i) => i.level === 'error'), []);
  const ext = HN.xml.parse(HN.snippets.newExtension('Ext'));
  assert.equal(HN.model.detectDocType(ext), 'extension');
  const goal = HN.snippets.goalElement('fileupload');
  assert.equal(HN.xml.attr(goal, 'destTarget'), 'targetComp');
  assert.equal(HN.xml.attr(goal, 'decrypt'), 'false');
  const action = HN.snippets.actionElement('AddIRCMessage');
  assert.equal(HN.xml.attr(action, 'TargetComp'), 'targetComp');
  assert.ok(HN.xml.textOf(action).length > 0);
});

/* ------------------------------------------------------------ schema -- */

test('schema: reference database is searchable', () => {
  const all = HN.schema.reference();
  assert.ok(all.length > 150);
  const r = HN.schema.searchReference('fileupload');
  assert.ok(r.some((e) => e.title === 'goal type="fileupload"'));
  assert.equal(HN.schema.findActionTag('AddIRCMessage').text, true);
  assert.equal(HN.schema.portInfo(22).programs, 'SSHCrack');
  assert.ok(HN.schema.searchReference('DEC').length >= 0);
});

/* ---------------------------------------- saved-game mission snapshot -- */

test('model: saved-game missions store goals/next as attributes (saveAttr format)', () => {
  const doc = HN.xml.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'mini_save.xml'), 'utf8'));
  const save = HN.model.parseSave(doc);
  const m = save.mission;
  assert.equal(m.format, 'saveAttr');
  assert.equal(m.goalsAttr, 'Content/Missions/Intro.xml');
  assert.equal(m.goals.length, 0);
  assert.equal(m.next.format, 'attr');
  assert.equal(m.next.target, 'SecondMission.xml');
  assert.equal(m.emailFormat, 'save');
  assert.equal(m.email.sender, 'Bit');
  assert.equal(m.end.format, 'save');
  assert.equal(m.end.name, '');
  assert.equal(m.ordered, true);
  assert.equal(save.branchMissions.length, 1);
  assert.equal(save.branchMissions[0].next.target, 'NONE');
  const issues = HN.validate.validateMission(m, doc).filter((i) => i.level === 'error');
  assert.deepEqual(issues, []);
});

test('graph: saveAttr missions still produce next/branch edges', () => {
  const doc = HN.xml.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'mini_save.xml'), 'utf8'));
  const save = HN.model.parseSave(doc);
  const g = HN.model.buildMissionGraph([{ key: 's1', path: 'SaveMission.xml', mission: save.mission }]);
  assert.equal(g.edges.length, 1);
  assert.equal(g.edges[0].kind, 'next');
  assert.equal(g.edges[0].raw, 'SecondMission.xml');
  assert.equal(g.edges[0].missing, true);
});

test('model: missionStart/End/nextMission editing formats', () => {
  const doc = HN.xml.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'mini_mission.xml'), 'utf8'));
  const m = HN.model.parseMission(doc.root);
  assert.equal(m.format, 'file');
  assert.equal(m.next.format, 'file');
  assert.equal(m.emailFormat, 'file');
  assert.equal(m.end.format, 'file');
  assert.equal(m.end.name, 'addRank');
});
