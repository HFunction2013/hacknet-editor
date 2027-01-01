/* Hacknet Editor - core/snippets.js
 * Templates for creating new documents and for inserting typed elements
 * (goals, actions, daemons...) with the attributes the schema declares.
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});
  var X = NS.xml;
  var S = NS.schema;

  function decl() { return '<?xml version="1.0" encoding="UTF-8"?>'; }

  function toXml(rootEl) {
    return decl() + '\n' + X.serialize({ children: [rootEl] }).replace(/^\n+/, '');
  }

  /* Attribute placeholder generator used when a schema tag has no examples. */
  function placeholderFor(name) {
    var n = name.toLowerCase();
    if (n.indexOf('comp') >= 0 || n === 'target') return 'targetComp';
    if (n.indexOf('file') >= 0) return 'Missions/Example.xml';
    if (n.indexOf('delayhost') >= 0) return 'delayNode';
    if (n === 'delay') return '1.0';
    if (n.indexOf('color') >= 0) return '50,237,212';
    if (n.indexOf('time') >= 0) return '1.0';
    if (n.indexOf('name') >= 0 || n === 'title' || n === 'alerttitle') return 'Name';
    if (n.indexOf('pass') >= 0) return 'password';
    if (n.indexOf('url') >= 0) return 'Web/MySite/index.html';
    if (n.indexOf('folder') >= 0 || n.indexOf('path') >= 0) return 'home';
    if (n.indexOf('ip') >= 0) return '167.194.132.7';
    if (n === 'port' || n === 'ports') return '80';
    if (n.indexOf('level') >= 0) return '1';
    if (n.indexOf('solution') >= 0) return 'ABC123';
    if (n.indexOf('username') >= 0 || n === 'user') return 'user';
    return '';
  }

  function attrsFromSchema(def) {
    var attrs = {};
    (def.attrs || []).forEach(function (a) { attrs[a] = placeholderFor(a); });
    if (def.enum) attrs[def.enum.attr] = def.enum.values[0];
    return attrs;
  }

  /* -------------------------------------------------------- documents -- */

  function newMission(id) {
    var root = X.element('mission', { id: id || 'newMission', activeCheck: 'false', shouldIgnoreSenderVerification: 'false' }, [
      X.element('goals', null, [X.element('goal', { type: 'getadmin', target: 'targetComp' })]),
      X.element('nextMission', { IsSilent: 'false' }, 'NONE'),
      X.element('posting', { title: 'New Mission', reqs: '', requiredRank: '0' }, 'Describe the mission for hub listings.'),
      X.element('email', null, [
        X.element('sender', null, 'Sender'),
        X.element('subject', null, 'New Mission Subject'),
        X.element('body', null, 'Write the mission e-mail body here.'),
        X.element('attachments', null, [
          X.element('note', { title: 'Hint' }, 'A note attached to the e-mail.'),
          X.element('link', { comp: 'targetComp' })
        ])
      ])
    ]);
    return toXml(root);
  }

  function newComputer(id) {
    var root = X.element('Computer', { id: id || 'newComputer', name: 'New Computer', ip: '167.194.132.7', security: '2', type: '1' }, [
      X.element('adminPass', { pass: 'password' }),
      X.element('account', { username: 'user', password: 'pass', type: 'ALL' }),
      X.element('ports', null, '21, 22, 25, 80'),
      X.element('portsForCrack', { val: '1' }),
      X.element('trace', { time: '30' }),
      X.element('file', { path: 'home', name: 'readme.txt' }, 'Hello from the new computer.'),
      X.element('mailServer', { name: 'New Mail Server', color: '50,237,212', generateJunk: 'true' }, [
        X.element('email', { recipient: 'user', sender: 'Sender', subject: 'Welcome' }, 'Body text of the e-mail.')
      ])
    ]);
    return toXml(root);
  }

  function newFaction(id) {
    var root = X.element('CustomFaction', { name: 'New Faction', id: id || 'newfaction', playerVal: '0' }, [
      X.element('Action', { ValueRequired: '1' }, [
        X.element('AddIRCMessage', { Author: 'System', TargetComp: 'hubServer', Delay: '1.0' }, 'The player reached rank 1.'),
        X.element('RunFunction', { FunctionName: 'addFlags:myFactionRank1', FunctionValue: '0' })
      ])
    ]);
    return toXml(root);
  }

  function newConditionalActions() {
    var root = X.element('ConditionalActions', null, [
      X.element('Instantly', null, [
        X.element('RunFunction', { FunctionName: 'addFlags:exampleFlag', FunctionValue: '0' })
      ]),
      X.element('OnConnect', { target: 'examplePC' }, [
        X.element('AddIRCMessage', { Author: 'System', TargetComp: 'examplePC', Delay: '0.5' }, 'Hello @#PLAYERNAME#')
      ]),
      X.element('HasFlags', { requiredFlags: 'exampleFlag' }, [
        X.element('ShowNode', { Target: 'examplePC', DelayHost: 'examplePC', Delay: '0.5' })
      ])
    ]);
    return toXml(root);
  }

  function newExtension(name) {
    var root = X.element('HacknetExtension', null, [
      X.element('Language', null, 'en'),
      X.element('Name', null, name || 'New Extension'),
      X.element('AllowSaves', null, 'true'),
      X.element('StartingMission', null, 'Missions/FirstMission.xml'),
      X.element('StartingActions', null, 'Actions/StartActions.xml'),
      X.element('Description', null, 'A new Hacknet extension.'),
      X.element('Faction', null, 'Factions/FirstFaction.xml'),
      X.element('StartsWithTutorial', null, 'false'),
      X.element('HasIntroStartup', null, 'true')
    ]);
    return toXml(root);
  }

  function newApplication() {
    return decl() + '\n' + toXml(X.element('application', { version: '2.2' }, [
      X.element('appName', null, 'Example App'),
      X.element('appVersion', null, '1.0.0'),
      X.element('appPrice', null, '0'),
      X.element('appDescription', null, 'App description'),
      X.element('appUnlockFile', { targetComp: 'targetComp', targetPath: 'home', targetFile: 'unlock.txt' })
    ]));
  }

  /* --------------------------------------------------------- elements -- */

  function goalElement(type, values) {
    var def = S.findGoalType(type);
    var attrs = { type: type };
    if (def) {
      def.fields.forEach(function (f) {
        if (values && values[f.name] !== undefined && values[f.name] !== '') attrs[f.name] = values[f.name];
        else if (f.def !== undefined && !f.required) attrs[f.name] = f.def;
        else if (f.required) attrs[f.name] = (values && values[f.name]) || 'targetComp';
      });
    }
    return X.element('goal', attrs);
  }

  function actionElement(tag, values) {
    var def = S.findActionTag(tag);
    var attrs = {};
    if (def) {
      Object.keys(attrsFromSchema(def)).forEach(function (k) {
        attrs[k] = values && values[k] !== undefined ? values[k] : (def.text ? attrsFromSchema(def)[k] : attrsFromSchema(def)[k]);
      });
    }
    var el = X.element(tag, attrs);
    if (def && def.text) X.setText(el, values && values.__text ? values.__text : 'Text content');
    return el;
  }

  function conditionElement(tag) {
    var def = S.findConditionTag(tag);
    var attrs = {};
    if (def) attrsFromSchema(def);
    var el = X.element(tag, def ? attrsFromSchema(def) : {});
    X.setText(el, '\n');
    return el;
  }

  /* Templates for the more complex Computer content tags. */
  var CONTENT_TEMPLATES = {
    mailServer: function () {
      return X.element('mailServer', { name: 'My Mail Server', color: '50,237,212', generateJunk: 'true' }, [
        X.element('email', { recipient: 'user', sender: 'Sender', subject: 'Subject' }, 'Mail body')
      ]);
    },
    uploadServerDaemon: function () {
      return X.element('uploadServerDaemon', { name: 'Upload Dropbox', folder: 'Drop', needsAuth: 'false', color: '204,116,212' });
    },
    addWebServer: function () {
      return X.element('addWebServer', { name: 'Website Server', url: 'Web/MySite/index.html' });
    },
    messageBoard: function () {
      return X.element('messageBoard', { name: 'Message Board' }, [X.element('thread', null, 'Docs/Threads/thread1.txt')]);
    },
    missionHubServer: function () {
      return X.element('missionHubServer', { groupName: 'MyGroup', serviceName: 'Contract Hub', missionFolderPath: 'Missions/Hub', themeColor: '200,10,10', lineColor: '255,80,80', backgroundColor: '20,20,20', allowAbandon: 'false' });
    },
    variableMissionListingServer: function () {
      return X.element('variableMissionListingServer', { name: 'Listing Server', iconPath: 'Logo.png', articleFolderPath: 'Docs/Articles', color: '120,200,2', assigner: 'false', public: 'false', title: 'News' });
    },
    eosDevice: function () {
      return X.element('eosDevice', { name: 'ePhone', id: 'myEosDevice', icon: 'ePhone2', empty: 'true', passOverride: 'alpine' }, [
        X.element('note', null, 'Note title\nNote body'),
        X.element('mail', { username: 'user@jmail.com', pass: 'mailpass' }),
        X.element('file', { path: 'eos/test', name: 'crackedFile.txt' }, 'Jailbroken files')
      ]);
    },
    DHSDaemon: function () {
      return X.element('DHSDaemon', { groupName: 'Hub', addsFactionPointOnMissionComplete: 'true', autoClearMissionsOnPlayerComplete: 'true', themeColor: '255, 255, 161', allowContractAbbandon: 'false' }, [
        X.element('agent', { name: 'Agent1', pass: 'pass1', color: '209,74,48' })
      ]);
    },
    IRCDaemon: function () {
      return X.element('IRCDaemon', { themeColor: '67,204,148', name: 'IRC Channel', needsLogin: 'false' }, [
        X.element('user', { name: 'User1', color: '0,209,232' }),
        X.element('post', { user: 'User1' }, 'Hello world')
      ]);
    },
    DatabaseDaemon: function () {
      return X.element('DatabaseDaemon', { Permissions: 'private', DataType: 'TextRecord', Foldername: 'database', Color: '85,0,150', AdminEmailAccount: 'admin@mail.com', AdminEmailHostID: 'mailServerComp', Name: 'Database' }, [
        X.element('TextRecord', null, [X.element('Title', null, 'Record Title'), X.element('Data', null, 'Body')])
      ]);
    },
    CreditsDaemon: function () {
      return X.element('CreditsDaemon', { Title: 'Credits', ButtonText: 'Complete', ConditionalActionSetToRunOnButtonPressPath: 'Actions/CreditsDone.xml' });
    },
    LogoDaemon: function () {
      return X.element('LogoDaemon', { Name: 'Logo', ShowsTitle: 'true', TextColor: '47,212,163,200', LogoImagePath: 'Logo.png' }, 'Lines shown under the logo');
    },
    LogoCustomConnectDisplayDaemon: function () {
      return X.element('LogoCustomConnectDisplayDaemon', { logo: 'Logo.png', title: 'Title.png', overdrawLogo: 'true', buttonAlignment: 'left' });
    },
    WhitelistAuthenticatorDaemon: function () {
      return X.element('WhitelistAuthenticatorDaemon', { SelfAuthenticating: 'false' });
    },
    HeartMonitor: function () {
      return X.element('HeartMonitor', { patient: 'J_Stalvern' });
    },
    customthemefile: function () {
      return X.element('customthemefile', { path: 'sys', name: 'Custom_x-server.sys', themePath: 'Themes/CustomTheme.xml' });
    },
    encryptedFile: function () {
      return X.element('encryptedFile', { path: 'home', name: 'secret.dec', extension: '.txt', ip: '192.168.1.1', header: 'Header', pass: 'password' }, 'Encrypted content');
    },
    memoryDumpFile: function () {
      return X.element('memoryDumpFile', { path: 'home', name: 'dump.md' }, [
        X.element('Memory', null, [X.element('Data', null, [X.element('Block', null, 'memory string')]), X.element('Commands', null, [X.element('Command', null, 'connect 1.2.3.4')])])
      ]);
    }
  };

  function contentTagElement(tag) {
    if (CONTENT_TEMPLATES[tag]) return CONTENT_TEMPLATES[tag]();
    var def = S.findContentTag(tag);
    var el = X.element(tag, def ? attrsFromSchema(def) : {});
    if (def && def.text) X.setText(el, 'Text content');
    return el;
  }

  NS.snippets = {
    newMission: newMission,
    newComputer: newComputer,
    newFaction: newFaction,
    newConditionalActions: newConditionalActions,
    newExtension: newExtension,
    newApplication: newApplication,
    goalElement: goalElement,
    actionElement: actionElement,
    conditionElement: conditionElement,
    contentTagElement: contentTagElement,
    toXml: toXml
  };
})();
