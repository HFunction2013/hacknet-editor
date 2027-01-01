/* Hacknet Editor - core/schema.js
 * Curated knowledge base of the Hacknet save format and the extension/content
 * XML schema (missions, computers/daemons, factions/actions, ExtensionInfo).
 *
 * Sources: the official Hacknet Extensions guide ("Extensions Infodump"),
 * katai5plate/Hacknet_Mod_Docs reference files (Computer.xml, Mission.xml,
 * FactionAndActions.xml, ExtensionInfo.xml) and the decompiled game code
 * (cbluoss/OpenHacknet: Computer.cs, Folder.cs, ActiveMission.cs, daemons...).
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});

  var F = function (name, extra) {
    var f = { name: name };
    if (extra) Object.keys(extra).forEach(function (k) { f[k] = extra[k]; });
    return f;
  };

  var enums = {
    computerTypes: [
      { value: '1', label: 'Corporate (1)' },
      { value: '2', label: 'Home (2)' },
      { value: '3', label: 'Server (3)' },
      { value: '4', label: 'Empty (4)' },
      { value: '5', label: 'eOS device (5, save only)' }
    ],
    specs: [
      { value: 'none', label: 'none (normal node)' },
      { value: 'player', label: 'player (the player computer)' },
      { value: 'mail', label: 'mail (default mail server)' }
    ],
    icons: ['laptop', 'chip', 'kellis', 'tablet', 'ePhone', 'ePhone2', 'Psylance', 'PacificAir', 'Alchemist',
      'DLCLaptop', 'DLCPC1', 'DLCPC2', 'DLCServer'],
    adminTypes: [
      { value: 'none', label: 'none (no auto admin)' },
      { value: 'basic', label: 'basic (reset after ~15s)' },
      { value: 'progress', label: 'progress (reset if not admin)' },
      { value: 'fast', label: 'fast (fast reset)' }
    ],
    userTypes: [
      { value: '0', label: '0 ADMIN' },
      { value: '1', label: '1 ALL (can delete files)' },
      { value: '2', label: '2 MAIL (mail account)' },
      { value: '3', label: '3 MISSIONLIST' }
    ],
    ports: [
      { port: 21, key: 'ftp', label: 'FTP', programs: 'FTPBounce / FTPSprint', wildcard: '#FTP_CRACK# / #FTP_FAST_EXE#' },
      { port: 22, key: 'ssh', label: 'SSH', programs: 'SSHCrack', wildcard: '#SSH_CRACK#' },
      { port: 25, key: 'smtp', label: 'SMTP', programs: 'SMTPoverflow', wildcard: '#SMTP_CRACK#' },
      { port: 80, key: 'web', label: 'HTTP', programs: 'WebServerWorm', wildcard: '#WEB_CRACK#' },
      { port: 1433, key: 'sql', label: 'SQL', programs: 'SQLBufferOverflow / SQL_MemCorrupt', wildcard: '#SQL_CRACK#' },
      { port: 104, key: 'medical', label: 'Medical', programs: 'KBTPortTest', wildcard: '#MEDICAL_PROGRAM#' },
      { port: 6881, key: 'torrent', label: 'BitTorrent', programs: 'TorrentStreamInjector', wildcard: '#TORRENT_EXE#' },
      { port: 443, key: 'ssl', label: 'HTTPS', programs: 'SSLTrojan', wildcard: '#SSL_EXE#' },
      { port: 192, key: 'pacific', label: 'Pacific Dedicated', programs: 'PacificPortcrusher', wildcard: '#PACIFIC_EXE#' },
      { port: 554, key: 'rtsp', label: 'RTSP', programs: 'RTSPCrack', wildcard: '#RTSP_EXE#' }
    ],
    alertTypes: ['mail', 'irc', 'irchub', 'board'],
    netmapSortMethods: ['scatter', 'grid', 'seqgrid', 'CHAOS'],
    themeNames: ['TerminalOnlyBlack', 'HacknetBlue', 'HacknetTeal', 'HacknetYellow', 'HacknetWhite',
      'HacknetPurple', 'HacknetMint', 'HackerGreen'],
    lockModules: ['terminal', 'ram', 'netmap', 'display']
  };

  var musicTracks = [
    { val: '1', name: 'Revolve' }, { val: '2', name: 'The_Quickening' }, { val: '3', name: 'TheAlgorithm' },
    { val: '4', name: 'Ryan3' }, { val: '5', name: 'Bit(Ending)' }, { val: '6', name: 'Rico_Puestel-Roja_Drifts_By' },
    { val: '7', name: 'out_run_the_wolves' }, { val: '8', name: 'Irritations' }, { val: '9', name: 'Broken_Boy' },
    { val: '10', name: 'Ryan10' }, { val: '11', name: 'tetrameth' }
  ];
  var dlcMusicTracks = [
    { val: '1', name: 'Remi2' }, { val: '2', name: 'snidelyWhiplash' }, { val: '3', name: 'Slow_Motion' },
    { val: '4', name: 'World_Chase' }, { val: '5', name: 'HOME_Resonance' }, { val: '6', name: 'Remi_Finale' },
    { val: '7', name: 'RemiDrone' }, { val: '8', name: 'DreamHead' }, { val: '9', name: 'Userspacelike' },
    { val: '10', name: 'CrashTrack' }
  ];

  /* ------------------------------------------------------------ goals -- */

  var goalTypes = [
    { type: 'filedeletion', desc: 'Delete a file on the target computer.',
      fields: [F('target', { required: true, hint: 'computer id' }), F('file', { required: true }), F('path', { def: 'home' })] },
    { type: 'clearfolder', desc: 'Delete ALL files in a folder of the target computer.',
      fields: [F('target', { required: true, hint: 'computer id' }), F('path', { def: 'home' })] },
    { type: 'filedownload', desc: 'Download (scp) a file from the target computer.',
      fields: [F('target', { required: true }), F('file', { required: true }), F('path', { def: 'home' })] },
    { type: 'filechange', desc: 'Add (or with removal="true" remove) the keyword text in a file, usually with the replace command.',
      fields: [F('target', { required: true }), F('file', { required: true }), F('path', { def: 'home' }),
        F('keyword', { required: true }), F('removal', { def: 'false', bool: true }), F('caseSensitive', { def: 'false', bool: true })] },
    { type: 'fileupload', desc: 'Upload a file to another computer (e.g. an upload server drop folder). decrypt="true" requires a decyphered .dec file.',
      fields: [F('target', { required: true }), F('file', { required: true }), F('path', { def: 'home' }),
        F('destTarget', { required: true }), F('destPath', { def: 'Drop/Uploads' }), F('decrypt', { def: 'false', bool: true }),
        F('decryptPass')] },
    { type: 'getadmin', desc: 'Player must have admin on the target when replying.',
      fields: [F('target', { required: true })] },
    { type: 'getadminpasswordstring', desc: 'Reply must contain the current admin password of the target (DLC).',
      fields: [F('target', { required: true })] },
    { type: 'getstring', desc: 'Reply "Additional Info" must contain this string.',
      fields: [F('target', { required: true, hint: 'required reply string' })] },
    { type: 'hasflag', desc: 'Only complete when the target flag is set.',
      fields: [F('target', { required: true, hint: 'flag name' })] },
    { type: 'sendemail', desc: 'An email with this subject must have been sent to the recipient on the mail server.',
      fields: [F('mailServer', { required: true, hint: 'mail server computer id' }), F('recipient', { required: true }), F('subject', { required: true })] },
    { type: 'delay', desc: 'Does not complete until N seconds after the first completion attempt (use with activeCheck).',
      fields: [F('time', { required: true, hint: 'seconds' })] },
    { type: 'AddDegree', desc: 'Add a degree for the owner on the academic database (computer id must be "academic").',
      fields: [F('owner', { required: true }), F('degree', { required: true }), F('uni', { required: true }), F('gpa', { required: true })] },
    { type: 'wipedegrees', desc: 'Remove all degrees of the owner (computer id must be "academic").',
      fields: [F('owner', { required: true })] }
  ];

  /* --------------------------------------------- mission start/end funcs -- */

  var missionFunctions = [
    { name: 'setFaction', val: false, arg: true, argHint: 'faction id, e.g. entropy', desc: 'Set the player\'s current faction.' },
    { name: 'addRank', val: true, desc: 'Add val to the rank of the current faction.' },
    { name: 'addRankSilent', val: true, desc: 'Same as addRank without the faction status e-mail.' },
    { name: 'addRankFaction', val: true, arg: true, argHint: 'faction name, e.g. CSEC', desc: 'Add val to the rank of the named faction.' },
    { name: 'addFlags', val: false, arg: true, argHint: 'flag1,flag2', desc: 'Add one or more flags.' },
    { name: 'removeFlags', val: false, arg: true, argHint: 'flag1,flag2', desc: 'Remove one or more flags.' },
    { name: 'changeSong', val: true, tracks: musicTracks, desc: 'Switch background music (val = track number).' },
    { name: 'changeSongDLC', val: true, tracks: dlcMusicTracks, desc: 'Switch to a Labyrinths DLC track (val = track number).' },
    { name: 'loadConditionalActions', val: false, arg: true, argHint: 'Actions/MyActions.xml', desc: 'Load a conditional action set.' },
    { name: 'setHubServer', val: false, arg: true, argHint: 'computer id', desc: 'Visually mark this server as the hub.' },
    { name: 'setAssetServer', val: false, arg: true, argHint: 'computer id', desc: 'Visually mark this server as the asset server.' },
    { name: 'playCustomSong', val: false, arg: true, argHint: 'Music/Song.ogg', desc: 'Fade to a custom Ogg song (not on XNA).' },
    { name: 'playCustomSongImmediatley', val: false, arg: true, argHint: 'Music/Song.ogg', desc: 'Instantly switch to a custom Ogg song.' }
  ];

  var attachmentTypes = [
    { tag: 'note', attrs: ['title'], text: true, desc: 'A note popup attached to the e-mail.' },
    { tag: 'link', attrs: ['comp'], text: false, desc: 'Adds a netmap link to the computer id.' },
    { tag: 'account', attrs: ['comp', 'user', 'pass'], text: false, desc: 'Reveals an account (autocomplete) on the computer.' }
  ];

  /* ----------------------------------------------------------- actions -- */

  var actionTags = [
    { tag: 'RunFunction', group: 'Mission', attrs: ['FunctionName', 'FunctionValue'], desc: 'Run a mission function (changeSong, addRank, addFlags...).' },
    { tag: 'LoadMission', group: 'Mission', attrs: ['MissionName'], desc: 'Immediately load a mission, replacing the current one and sending its e-mail.' },
    { tag: 'AddMissionToHubServer', group: 'Mission', attrs: ['MissionFilepath', 'TargetComp', 'AssignmentTag'], desc: 'Add a mission to a hub / listing / DHS server.' },
    { tag: 'RemoveMissionFromHubServer', group: 'Mission', attrs: ['MissionFilepath', 'TargetComp'], desc: 'Remove a mission from a hub server.' },
    { tag: 'AddThreadToMissionBoard', group: 'Mission', attrs: ['ThreadFilepath', 'TargetComp'], desc: 'Add a thread to a /el message board.' },
    { tag: 'AddAsset', group: 'Files', attrs: ['FileName', 'FileContents', 'TargetComp', 'TargetFolderpath'], desc: 'Create a file on a computer (single line content, wildcards allowed).' },
    { tag: 'CopyAsset', group: 'Files', attrs: ['DestFilePath', 'DestComp', 'SourceComp', 'SourceFileName', 'SourceFilePath'], desc: 'Copy a file between computers.' },
    { tag: 'DeleteFile', group: 'Files', attrs: ['TargetComp', 'FilePath', 'FileName', 'DelayHost', 'Delay'], desc: 'Delete a file from a computer.' },
    { tag: 'AppendToFile', group: 'Files', attrs: ['DelayHost', 'Delay', 'TargetComp', 'TargetFolderpath', 'TargetFilename'], text: true, desc: 'Append the tag content to a file.' },
    { tag: 'AddIRCMessage', group: 'Chat', attrs: ['Author', 'TargetComp', 'Delay'], text: true, desc: 'Post a message to an IRC / DHS daemon (supports !ATTACHMENT:... syntax).' },
    { tag: 'AddConditionalActions', group: 'Flow', attrs: ['Filepath', 'DelayHost', 'Delay'], desc: 'Load another conditional action set.' },
    { tag: 'SaveGame', group: 'Flow', attrs: ['DelayHost', 'Delay'], desc: 'Save the game.' },
    { tag: 'LaunchHackScript', group: 'Hacking', attrs: ['Filepath', 'DelayHost', 'Delay', 'SourceComp', 'TargetComp', 'RequireLogsOnSource', 'RequireSourceIntact'], desc: 'Run a hacker script from SourceComp against TargetComp.' },
    { tag: 'CrashComputer', group: 'Hacking', attrs: ['TargetComp', 'CrashSource', 'DelayHost', 'Delay'], desc: 'Crash a computer (playerComp blue-screens the player).' },
    { tag: 'KillExe', group: 'Hacking', attrs: ['DelayHost', 'Delay', 'ExeName'], desc: 'Kill running exes whose name contains the string ("*" kills all).' },
    { tag: 'GivePlayerUserAccount', group: 'Accounts', attrs: ['DelayHost', 'Delay', 'TargetComp', 'Username'], desc: 'Reveal an account to the player (autocomplete).' },
    { tag: 'ChangeIP', group: 'Network', attrs: ['DelayHost', 'Delay', 'TargetComp', 'NewIP'], desc: 'Change the IP of a computer (#RANDOM_IP# allowed).' },
    { tag: 'HideNode', group: 'Network', attrs: ['DelayHost', 'Delay', 'TargetComp'], desc: 'Hide a node from the netmap.' },
    { tag: 'ShowNode', group: 'Network', attrs: ['DelayHost', 'Delay', 'Target'], desc: 'Reveal a node on the netmap.' },
    { tag: 'HideAllNodes', group: 'Network', attrs: ['DelayHost', 'Delay'], desc: 'Un-reveal every node on the netmap.' },
    { tag: 'ChangeNetmapSortMethod', group: 'Network', attrs: ['DelayHost', 'Delay', 'Method'], enum: { attr: 'Method', values: ['scatter', 'grid', 'seqgrid', 'CHAOS'] }, desc: 'Change the netmap layout method.' },
    { tag: 'ChangeAlertIcon', group: 'Network', attrs: ['Target', 'Type', 'DelayHost', 'Delay'], enum: { attr: 'Type', values: ['mail', 'irc', 'irchub', 'board'] }, desc: 'Point the alert icon at another server.' },
    { tag: 'SwitchToTheme', group: 'UI', attrs: ['ThemePathOrName', 'FlickerInDuration', 'DelayHost', 'Delay'], desc: 'Switch theme by name or path.' },
    { tag: 'StartScreenBleedEffect', group: 'UI', attrs: ['AlertTitle', 'CompleteAction', 'TotalDurationSeconds', 'DelayHost', 'Delay'], text: true, desc: 'Start the red screen-bleed effect; body lines show in the alert box.' },
    { tag: 'CancelScreenBleedEffect', group: 'UI', attrs: ['DelayHost', 'Delay'], desc: 'Cancel a screen-bleed effect.' },
    { tag: 'SetLock', group: 'UI', attrs: ['DelayHost', 'Delay', 'Module', 'IsLocked', 'IsHidden'], enum: { attr: 'Module', values: ['terminal', 'ram', 'netmap', 'display'] }, desc: 'Lock/unlock and hide/show a UI module.' }
  ];

  var conditionTags = [
    { tag: 'Action', file: 'CustomFaction', attrs: ['ValueRequired', 'Flags'], desc: 'Faction action: triggers when playerVal reaches ValueRequired and/or the Flags are owned.' },
    { tag: 'Instantly', file: 'ConditionalActions', attrs: ['needsMissionComplete'], desc: 'Runs immediately when the set is loaded, in document order.' },
    { tag: 'OnConnect', file: 'ConditionalActions', attrs: ['target', 'needsMissionComplete', 'requiredFlags'], desc: 'Triggers when the player connects to the target computer.' },
    { tag: 'OnDisconnect', file: 'ConditionalActions', attrs: ['target'], desc: 'Triggers when the player disconnects (target "NONE" = any).' },
    { tag: 'OnAdminGained', file: 'ConditionalActions', attrs: ['target'], desc: 'Triggers when the player becomes admin of the target.' },
    { tag: 'HasFlags', file: 'ConditionalActions', attrs: ['requiredFlags'], desc: 'Triggers once the player owns all listed flags.' },
    { tag: 'DoesNotHaveFlags', file: 'ConditionalActions', attrs: ['Flags'], desc: 'Triggers when the player owns none of the listed flags.' }
  ];

  /* ------------------------------------ Computer / content XML (mods) -- */

  var computerContentTags = [
    { group: 'Header & Security', tag: 'adminPass', attrs: ['pass'], desc: 'Set the admin password.' },
    { group: 'Header & Security', tag: 'account', attrs: ['username', 'password', 'type'], enum: { attr: 'type', values: ['ADMIN', 'ALL', 'MAIL', 'MISSIONLIST', '0', '1', '2', '3'] }, desc: 'Add an account (ADMIN/ALL/MAIL/MISSIONLIST or 0-3).' },
    { group: 'Header & Security', tag: 'ports', text: true, desc: 'Comma separated open port list, e.g. "21, 22, 25, 80".' },
    { group: 'Header & Security', tag: 'portRemap', text: true, desc: 'Remap ports: "web=1234,22=2".' },
    { group: 'Header & Security', tag: 'proxy', attrs: ['time'], desc: 'Proxy time multiplier (30s * time); -1 disables.' },
    { group: 'Header & Security', tag: 'portsForCrack', attrs: ['val'], desc: 'Number of ports needed for PortHack (>=100 = inviolable).' },
    { group: 'Header & Security', tag: 'firewall', attrs: ['level', 'solution', 'additionalTime'], desc: 'Firewall; level = solution length, -1 removes it.' },
    { group: 'Header & Security', tag: 'trace', attrs: ['time'], desc: 'Trace timer in seconds; -1 removes it.' },
    { group: 'Header & Security', tag: 'admin', attrs: ['type', 'resetPassword', 'isSuper'], enum: { attr: 'type', values: ['none', 'basic', 'progress', 'fast'] }, desc: 'Auto-admin reset behaviour.' },
    { group: 'Header & Security', tag: 'tracker', desc: 'Passive trace: hacked-back after disconnect when logs remain.' },
    { group: 'Network', tag: 'dlink', attrs: ['target'], desc: 'Link to another computer id (revealed by scan).' },
    { group: 'Network', tag: 'positionNear', attrs: ['target', 'position', 'total', 'extraDistance', 'force'], desc: 'Position this node around another one on the netmap.' },
    { group: 'Files', tag: 'file', attrs: ['path', 'name'], text: true, desc: 'A file; the text content supports wildcards (#PLAYER_IP# ...).' },
    { group: 'Files', tag: 'customthemefile', attrs: ['path', 'name', 'themePath'], desc: 'A theme .sys file referencing a custom theme.' },
    { group: 'Files', tag: 'encryptedFile', attrs: ['path', 'name', 'extension', 'ip', 'header', 'pass', 'double'], text: true, desc: 'A .dec encrypted file generated with DECHead.' },
    { group: 'Files', tag: 'memoryDumpFile', attrs: ['path', 'name'], desc: 'A memory dump file (Labyrinths).' },
    { group: 'Files', tag: 'Memory', desc: 'Memory block used by memory dumps (Data/Commands/Images).' },
    { group: 'Devices', tag: 'eosDevice', attrs: ['name', 'id', 'icon', 'empty', 'passOverride'], desc: 'Adds an eOS phone device; children: note, mail, file.' },
    { group: 'Daemons', tag: 'mailServer', attrs: ['name', 'color', 'generateJunk'], desc: 'Mail server; children: <email recipient sender subject>body</email>.' },
    { group: 'Daemons', tag: 'uploadServerDaemon', attrs: ['name', 'folder', 'needsAuth', 'color'], desc: 'Upload dropbox server.' },
    { group: 'Daemons', tag: 'addWebServer', attrs: ['name', 'url'], desc: 'HTML web server.' },
    { group: 'Daemons', tag: 'addOnlineWebServer', attrs: ['name', 'url'], desc: 'Online web server (flaky, one per computer).' },
    { group: 'Daemons', tag: 'messageBoard', attrs: ['name'], desc: '/el message board; children: <thread>path</thread>.' },
    { group: 'Daemons', tag: 'deathRowDatabase', desc: 'Death row database.' },
    { group: 'Daemons', tag: 'academicDatabase', desc: 'Academic database (People.All).' },
    { group: 'Daemons', tag: 'MedicalDatabase', desc: 'Medical database (People.All).' },
    { group: 'Daemons', tag: 'PointClicker', desc: 'PointClicker game.' },
    { group: 'Daemons', tag: 'ispSystem', desc: 'ISP system server.' },
    { group: 'Daemons', tag: 'HeartMonitor', attrs: ['patient'], desc: 'Pacemaker server; sets flag <patient>:DEAD on flatline.' },
    { group: 'Daemons', tag: 'SongChangerDaemon', desc: 'Switches the music on connect.' },
    { group: 'Daemons', tag: 'variableMissionListingServer', attrs: ['name', 'iconPath', 'articleFolderPath', 'color', 'assigner', 'public', 'title'], desc: 'Entropy / news listing server.' },
    { group: 'Daemons', tag: 'missionHubServer', attrs: ['groupName', 'serviceName', 'missionFolderPath', 'themeColor', 'lineColor', 'backgroundColor', 'allowAbandon'], desc: 'CSEC-style contract hub.' },
    { group: 'Daemons', tag: 'CreditsDaemon', attrs: ['Title', 'ButtonText', 'ConditionalActionSetToRunOnButtonPressPath'], desc: 'Ending credits screen (reads home/CreditsData.txt).' },
    { group: 'Daemons', tag: 'FastActionHost', desc: 'Efficient delayable-action host; put it first under <Computer>.' },
    { group: 'Labyrinths', tag: 'DHSDaemon', attrs: ['groupName', 'addsFactionPointOnMissionComplete', 'autoClearMissionsOnPlayerComplete', 'themeColor', 'allowContractAbbandon'], desc: 'Bibliotheque-style IRC hub; children: <agent name pass color/>.' },
    { group: 'Labyrinths', tag: 'IRCDaemon', attrs: ['themeColor', 'name', 'needsLogin'], desc: 'Plain IRC channel; children: user, post.' },
    { group: 'Labyrinths', tag: 'DatabaseDaemon', attrs: ['Permissions', 'DataType', 'Foldername', 'Color', 'AdminEmailAccount', 'AdminEmailHostID', 'Name'], desc: 'Database daemon with custom record types.' },
    { group: 'Labyrinths', tag: 'CustomConnectDisplayDaemon', desc: 'Labyrinths-style connect display.' },
    { group: 'Labyrinths', tag: 'LogoDaemon', attrs: ['Name', 'ShowsTitle', 'TextColor', 'LogoImagePath'], text: true, desc: 'Big logo + message lines on the connect screen.' },
    { group: 'Labyrinths', tag: 'LogoCustomConnectDisplayDaemon', attrs: ['logo', 'title', 'overdrawLogo', 'buttonAlignment'], desc: 'Nameplate logo connect display (left/middle/right).' },
    { group: 'Labyrinths', tag: 'WhitelistAuthenticatorDaemon', attrs: ['SelfAuthenticating', 'Remote'], desc: 'Whitelist server or remote whitelist client.' },
    { group: 'Labyrinths', tag: 'MarkovTextDaemon', attrs: ['Name', 'SourceFilesContentFolder'], desc: 'Generates text from source files.' }
  ];

  /* Daemon tags as they appear inside <daemons> of a saved game. */
  var saveDaemonTags = {
    MailServer: { label: 'Mail server', desc: 'E-mail accounts for this node.' },
    WebServer: { label: 'Web server', desc: 'Serves the HTML website stored on the node.' },
    OnlineWebServer: { label: 'Online web server', desc: 'External website.' },
    MissionHubServer: { label: 'Mission hub', desc: 'CSEC-style contract board.' },
    MissionListingServer: { label: 'Mission listing server', desc: 'Entropy-style listing board.' },
    MessageBoard: { label: 'Message board', desc: '/el message board.' },
    MedicalDatabase: { label: 'Medical database', desc: 'Medical records.' },
    AcademicDatabse: { label: 'Academic database', desc: 'University records (game tag keeps the "Databse" typo).' },
    DeathRowDatabase: { label: 'Death row database', desc: 'Death row records.' },
    PointClicker: { label: 'PointClicker', desc: 'PointClicker mini game.' },
    ispSystem: { label: 'ISP system', desc: 'ISP daemon.' },
    porthackheart: { label: 'Porthack heart', desc: 'Porthack heart daemon.' },
    HeartMonitor: { label: 'Pacemaker', desc: 'Heart monitor.' },
    SongChangerDaemon: { label: 'Song changer', desc: 'Changes music on connect.' },
    UploadServerDaemon: { label: 'Upload server', desc: 'Upload dropbox.' },
    IRCDaemon: { label: 'IRC daemon', desc: 'IRC channel.' },
    DHSDaemon: { label: 'DHS hub', desc: 'Bibliotheque-style hub.' },
    DatabaseDaemon: { label: 'Database daemon', desc: 'Custom database.' },
    AddEmailServer: { label: 'Add e-mail server', desc: 'Adds e-mails on connect.' },
    FastActionHost: { label: 'Fast action host', desc: 'Delayable action host.' },
    WhitelistAuthenticatorDaemon: { label: 'Whitelist authenticator', desc: 'Whitelist server.' },
    LogoDaemon: { label: 'Logo daemon', desc: 'Logo connect display.' },
    LogoCustomConnectDisplayDaemon: { label: 'Logo connect display', desc: 'Nameplate connect display.' },
    CustomConnectDisplayDaemon: { label: 'Custom connect display', desc: 'Custom connect screen.' },
    CreditsDaemon: { label: 'Credits daemon', desc: 'Credits screen.' },
    DLCHubServer: { label: 'DLC hub', desc: 'Labyrinths hub server.' },
    MarkovTextDaemon: { label: 'Markov text', desc: 'Procedural text daemon.' }
  };

  /* Wildcards usable in content XML files. */
  var wildcards = [
    { key: '#BINARY#', desc: '2000 characters of binary' },
    { key: '#BINARYSMALL#', desc: '1000 characters of binary' },
    { key: '#PLAYER_IP#', desc: 'IP of the player computer' },
    { key: '#PLAYERNAME#', desc: 'Player name' },
    { key: '#RANDOM_IP#', desc: 'Fresh random IP address' },
    { key: '#SSH_CRACK#', desc: 'SSHCrack.exe' },
    { key: '#FTP_CRACK#', desc: 'FTPBounce.exe' },
    { key: '#FTP_FAST_EXE#', desc: 'FTPSprint.exe' },
    { key: '#WEB_CRACK#', desc: 'WebServerWorm.exe' },
    { key: '#SMTP_CRACK#', desc: 'SMTPOverflow.exe' },
    { key: '#SQL_CRACK#', desc: 'SQLBufferOverflow.exe' },
    { key: '#MEDICAL_PROGRAM#', desc: 'KBTPortTest.exe' },
    { key: '#TORRENT_EXE#', desc: 'TorrentStreamInjector.exe' },
    { key: '#SSL_EXE#', desc: 'SSLTrojan.exe' },
    { key: '#PACIFIC_EXE#', desc: 'PacificPortcrusher.exe' },
    { key: '#RTSP_EXE#', desc: 'RTSPCrack.exe' },
    { key: '#HEXCLOCK_EXE#', desc: 'HexClock.exe' },
    { key: '#CLOCK_PROGRAM#', desc: 'Clock.exe' },
    { key: '#CLOCK_V2_EXE#', desc: 'Clockv2.exe' },
    { key: '#DECYPHER_PROGRAM#', desc: 'Decypher.exe' },
    { key: '#DECHEAD_PROGRAM#', desc: 'DECHead.exe' },
    { key: '#THEMECHANGER_EXE#', desc: 'ThemeChanger.exe' },
    { key: '#EOS_SCANNER_EXE#', desc: 'eosDeviceScan.exe' },
    { key: '#SECURITYTRACER_PROGRAM#', desc: 'SecurityTracer.exe' },
    { key: '#TRACEKILL_EXE#', desc: 'Tracekill.exe' },
    { key: '#EXT_SEQUENCER_EXE#', desc: 'ESequencer.exe' },
    { key: '#SHELL_OPENER_EXE#', desc: 'OpShell.exe' },
    { key: '#MEM_FORENSICS_EXE#', desc: 'MemForensics.exe' },
    { key: '#MEM_DUMP_GENERATOR#', desc: 'MemDumpGenerator.exe' },
    { key: '#SIGNAL_SCRAMBLER_EXE#', desc: 'SignalScramble.exe' },
    { key: '#NETMAP_ORGANIZER_EXE#', desc: 'NetmapOrganizer.exe' },
    { key: '#SHELL_CONTROLLER_EXE#', desc: 'ComShell.exe' },
    { key: '#NOTES_DUMPER_EXE#', desc: 'DNotes.exe' },
    { key: '#DLC_MUSIC_EXE#', desc: 'Tuneswap.exe' },
    { key: '#WHITE_THEME#', desc: 'White-Theme.sys' },
    { key: '#GREEN_THEME#', desc: 'Green-Theme.sys' },
    { key: '#YELLOW_THEME#', desc: 'Yellow-Theme.sys' },
    { key: '#TEAL_THEME#', desc: 'Teal-Theme.sys' },
    { key: '#BASE_THEME#', desc: 'Base-Theme.sys' },
    { key: '#PURPLE_THEME#', desc: 'LE-Theme.sys' },
    { key: '#MINT_THEME#', desc: 'Mint-Theme.sys' }
  ];

  /* Save file top level structure (HacknetSave). */
  var saveStructure = [
    { tag: 'Flags', desc: 'Space separated player flags written by Flags.GetSaveString (e.g. "startVer:v4.0545 flagA flagB").' },
    { tag: 'NetworkMap', desc: 'NetworkMap: <visible> indices of revealed nodes + <network> list of <computer>.' },
    { tag: 'mission', desc: 'The currently active mission (next, goals file, activeCheck, e-mail, endFunc, posting).' },
    { tag: 'branchMissions', desc: 'Parallel branch missions currently loaded (list of <mission>).' },
    { tag: 'AllFactions', desc: 'Faction progress: current attribute + EntropyFaction / Faction / HubFaction entries.' },
    { tag: 'other', desc: 'Music, homeNode, homeAssetsNode and other session settings.' }
  ];

  /* Save <computer> children. */
  var saveComputerChildren = [
    { tag: 'location', attrs: ['x', 'y'], desc: 'Netmap position (0..1 floats).' },
    { tag: 'security', attrs: ['level', 'traceTime', 'proxyTime', 'portsToCrack', 'adminIP'], desc: 'Security settings.' },
    { tag: 'admin', attrs: ['type', 'resetPass', 'isSuper'], desc: 'Auto administrator.' },
    { tag: 'links', text: true, desc: 'Space separated indices of linked computers inside <network>.' },
    { tag: 'firewall', attrs: ['complexity', 'solution', 'additionalDelay'], desc: 'Firewall.' },
    { tag: 'portsOpen', text: true, desc: 'Space separated open ports.' },
    { tag: 'users', desc: 'List of <user name pass type known />.' },
    { tag: 'daemons', desc: 'List of daemon tags (MailServer, WebServer, ...).' },
    { tag: 'filesystem', desc: 'Nested <folder name>/<file name> tree; root folder is "/".' }
  ];

  var extensionInfoTags = [
    { tag: 'Language', desc: 'Extension language code, e.g. en or zh-cn.' },
    { tag: 'Name', desc: 'Extension name.' },
    { tag: 'AllowSaves', desc: 'Whether the extension allows saving.' },
    { tag: 'StartingMission', desc: 'Mission file loaded on start.' },
    { tag: 'StartingActions', desc: 'Conditional action set run on start.' },
    { tag: 'Description', desc: 'Multi-line description shown in game.' },
    { tag: 'Faction', desc: 'Faction file (repeatable).' },
    { tag: 'StartsWithTutorial', desc: 'true/false.' },
    { tag: 'HasIntroStartup', desc: 'true/false.' },
    { tag: 'StartingTheme', desc: 'Theme xml or built-in theme name.' },
    { tag: 'IntroStartupSong', desc: 'Ogg file path.' },
    { tag: 'SequencerTargetID', desc: 'Target computer for Sequencer.exe.' },
    { tag: 'SequencerSpinUpTime', desc: 'Seconds.' },
    { tag: 'SequencerFlagRequiredForStart', desc: 'Required flag.' },
    { tag: 'ActionsToRunOnSequencerStart', desc: 'Conditional action file.' },
    { tag: 'WorkshopDescription', desc: 'Steam Workshop description.' },
    { tag: 'WorkshopLanguage', desc: 'Workshop language.' },
    { tag: 'WorkshopVisibility', desc: '0 public / 1 friends / 2 private.' },
    { tag: 'WorkshopTags', desc: 'Comma separated tags.' },
    { tag: 'WorkshopPreviewImagePath', desc: 'Preview image path.' },
    { tag: 'WorkshopPublishID', desc: 'Workshop item id.' }
  ];

  /* ----------------------------------------------- lookups & helpers -- */

  function findGoalType(type) {
    for (var i = 0; i < goalTypes.length; i++) if (goalTypes[i].type === type) return goalTypes[i];
    return null;
  }
  function findActionTag(tag) {
    for (var i = 0; i < actionTags.length; i++) if (actionTags[i].tag === tag) return actionTags[i];
    return null;
  }
  function findConditionTag(tag) {
    for (var i = 0; i < conditionTags.length; i++) if (conditionTags[i].tag === tag) return conditionTags[i];
    return null;
  }
  function findContentTag(tag) {
    for (var i = 0; i < computerContentTags.length; i++) if (computerContentTags[i].tag === tag) return computerContentTags[i];
    return null;
  }
  function findMissionFunction(name) {
    var base = String(name || '').split(':')[0].toLowerCase();
    for (var i = 0; i < missionFunctions.length; i++) if (missionFunctions[i].name.toLowerCase() === base) return missionFunctions[i];
    return null;
  }
  function portInfo(port) {
    for (var i = 0; i < enums.ports.length; i++) if (String(enums.ports[i].port) === String(port)) return enums.ports[i];
    return null;
  }

  /* Flat, searchable list used by the reference panel. */
  function buildReference() {
    var out = [];
    goalTypes.forEach(function (g) {
      out.push({ kind: 'goal', title: 'goal type="' + g.type + '"', where: 'Mission XML', desc: g.desc,
        fields: g.fields.map(function (f) { return f.name + (f.required ? '*' : '') + (f.def !== undefined ? '=' + f.def : ''); }).join(' ') });
    });
    missionFunctions.forEach(function (m) {
      out.push({ kind: 'function', title: m.name + (m.arg ? ':ARG' : ''), where: 'missionStart / missionEnd / RunFunction', desc: m.desc,
        fields: (m.val ? 'val (int) ' : '') + (m.argHint || m.arg || '') });
    });
    actionTags.forEach(function (a) {
      out.push({ kind: 'action', title: a.tag, where: 'Faction / ConditionalActions', desc: a.desc, fields: a.attrs.join(' ') + (a.text ? ' [text]' : '') });
    });
    conditionTags.forEach(function (c) {
      out.push({ kind: 'condition', title: c.tag, where: c.file + ' XML', desc: c.desc, fields: c.attrs.join(' ') });
    });
    computerContentTags.forEach(function (t) {
      out.push({ kind: 'content', title: '<' + t.tag + '>', where: 'Computer (extension) XML', desc: t.desc, fields: (t.attrs || []).join(' ') + (t.text ? ' [text]' : '') });
    });
    Object.keys(saveDaemonTags).forEach(function (t) {
      out.push({ kind: 'save-daemon', title: t, where: 'Save <daemons>', desc: saveDaemonTags[t].desc, fields: saveDaemonTags[t].label });
    });
    saveStructure.forEach(function (s) {
      out.push({ kind: 'save', title: '<' + s.tag + '>', where: 'HacknetSave (top level)', desc: s.desc, fields: s.attrs ? '' : '' });
    });
    saveComputerChildren.forEach(function (s) {
      out.push({ kind: 'save-computer', title: '<' + s.tag + '>', where: 'Save <computer>', desc: s.desc, fields: (s.attrs || []).join(' ') });
    });
    extensionInfoTags.forEach(function (s) {
      out.push({ kind: 'extension', title: '<' + s.tag + '>', where: 'ExtensionInfo.xml', desc: s.desc, fields: '' });
    });
    wildcards.forEach(function (w) {
      out.push({ kind: 'wildcard', title: w.key, where: 'Content XML file data', desc: w.desc, fields: '' });
    });
    attachmentTypes.forEach(function (a) {
      out.push({ kind: 'attachment', title: '<' + a.tag + '>', where: 'Mission <attachments>', desc: a.desc, fields: a.attrs.join(' ') });
    });
    enums.ports.forEach(function (p) {
      out.push({ kind: 'port', title: 'Port ' + p.port + ' (' + p.key + ')', where: 'Security', desc: p.programs + ' — opens with ' + p.wildcard, fields: '' });
    });
    enums.icons.forEach(function (icon) {
      out.push({ kind: 'icon', title: 'icon="' + icon + '"', where: 'Computer', desc: 'Netmap icon', fields: '' });
    });
    return out;
  }

  var referenceCache = null;
  function reference() { if (!referenceCache) referenceCache = buildReference(); return referenceCache; }

  function searchReference(query) {
    var q = String(query || '').trim().toLowerCase();
    var all = reference();
    if (!q) return all;
    var words = q.split(/\s+/);
    return all.filter(function (e) {
      var hay = (e.title + ' ' + e.where + ' ' + e.desc + ' ' + e.fields + ' ' + e.kind).toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }

  NS.schema = {
    enums: enums,
    goalTypes: goalTypes,
    missionFunctions: missionFunctions,
    attachmentTypes: attachmentTypes,
    actionTags: actionTags,
    conditionTags: conditionTags,
    computerContentTags: computerContentTags,
    saveDaemonTags: saveDaemonTags,
    saveStructure: saveStructure,
    saveComputerChildren: saveComputerChildren,
    extensionInfoTags: extensionInfoTags,
    wildcards: wildcards,
    musicTracks: musicTracks,
    dlcMusicTracks: dlcMusicTracks,
    findGoalType: findGoalType,
    findActionTag: findActionTag,
    findConditionTag: findConditionTag,
    findContentTag: findContentTag,
    findMissionFunction: findMissionFunction,
    portInfo: portInfo,
    reference: reference,
    searchReference: searchReference
  };
})();
