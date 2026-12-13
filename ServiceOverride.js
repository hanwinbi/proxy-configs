// ============================================================
// FlClash 覆写脚本：ClaudeRules 全套策略组 + 规则
// 用法：
//   1. 工具 → 进阶配置 → 覆写脚本 → 新建 → 粘贴全部内容（或通过 URL 导入）
//   2. 配置 → 订阅卡片 ⋮ → 更多 → 覆写 → 模式选「脚本」→ 勾选本脚本
//   3. 用覆写页的「预览」确认能看到 22 个策略组
// 说明：只接管 proxy-groups / rule-providers / rules / dns / sniffer，
//       不碰订阅里的 proxies、proxy-providers、端口、TUN，
//       并自动保留原订阅自带的专属节点 DNS 解析策略。
// ============================================================

function main(config) {
  config = config || {};

  // 是否启用 blackmatrix7 完整广告域名库（约 29 万条，与圈叉的 Advertising.list 一致）。
  // 默认关闭：完整库会拦截 edith-seb/lng.xiaohongshu.com 等，可能导致小红书图片、评论转圈；
  // 关闭时只用 Advertising.yaml 里的关键词和 IP 规则。
  var FULL_ADBLOCK = false;

  var URL_204 = 'http://cp.cloudflare.com/generate_204';
  var JUNK = '1\\.[1-9]x|[23]x|到期|重置|剩余|流量|官网|套餐|过期';

  var NAMES = [
    '⚡ 自动选择',
    '🇭🇰 Hong Kong',
    '🇹🇼 Taiwan',
    '🇸🇬 Singapore',
    '🇺🇸 United States',
    '🇯🇵 Japan',
    '🗺️ Regions',
    '🌍 Outside',
    '🍎 Apple',
    '🤖 AI Suite',
    '📺 China Media',
    '🎬 Global Media',
    '🎞️ Netflix',
    '🎵 Spotify',
    '▶️ YouTube',
    '🌐 Google',
    '🪟 Microsoft',
    '✈️ Telegram',
    '💬 Twitter',
    '🏎️ Speedtest',
    '🛑 AdBlock',
    '🐟 漏网之鱼'
  ];

  // include-all 会把其它策略组和内置策略也带进来，按整名反向排除一次
  var BUILTIN = 'DIRECT|REJECT|REJECT-DROP|PASS|COMPATIBLE';
  var SELF = '^(' + NAMES.join('|') + '|' + BUILTIN + ')$';
  var EX = '(?i)(' + JUNK + '|' + SELF + ')';
  var REGION = '🇭🇰|香港|hong\\s*kong|\\bhk\\b|🇹🇼|台湾|台北|taiwan|\\btw\\b|' +
    '🇸🇬|新加坡|狮城|singapore|\\bsg\\b|🇺🇸|美国|洛杉矶|圣何塞|西雅图|united\\s*states|\\bus\\b|' +
    '🇯🇵|日本|东京|大阪|japan|\\bjp\\b';
  var REGION_EX = '(?i)(' + JUNK + '|' + REGION + '|' + SELF + ')';

  var providers = Object.keys(config['proxy-providers'] || {});

  function source(group) {
    if (providers.length > 0) {
      group.use = providers;
    } else {
      group['include-all'] = true;
    }
    return group;
  }

  function bench(name, filter) {
    var group = {
      name: name,
      type: 'url-test',
      url: URL_204,
      interval: 1800,
      tolerance: 50,
      lazy: true,
      'exclude-filter': EX
    };
    if (filter) {
      group.filter = filter;
    }
    return source(group);
  }

  var groups = [
    bench('⚡ 自动选择'),
    bench('🇭🇰 Hong Kong', '(?i)(🇭🇰|香港|hong\\s*kong|\\bhk\\b)'),
    bench('🇹🇼 Taiwan', '(?i)(🇹🇼|台湾|台北|taiwan|\\btw\\b)'),
    bench('🇸🇬 Singapore', '(?i)(🇸🇬|新加坡|狮城|singapore|\\bsg\\b)'),
    bench('🇺🇸 United States', '(?i)(🇺🇸|美国|洛杉矶|圣何塞|西雅图|united\\s*states|\\bus\\b)'),
    bench('🇯🇵 Japan', '(?i)(🇯🇵|日本|东京|大阪|japan|\\bjp\\b)'),
    source({
      name: '🗺️ Regions',
      type: 'select',
      'exclude-filter': REGION_EX
    })
  ];

  groups.push(
    { name: '🌍 Outside', type: 'select', proxies: ['⚡ 自动选择', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇯🇵 Japan', '🗺️ Regions', '🇺🇸 United States', '🇸🇬 Singapore', 'DIRECT'] },
    { name: '🍎 Apple', type: 'select', proxies: ['DIRECT', '🌍 Outside', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States'] },
    { name: '🤖 AI Suite', type: 'select', proxies: ['🌍 Outside', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States'] },
    { name: '📺 China Media', type: 'select', proxies: ['DIRECT', '🌍 Outside'] },
    { name: '🎬 Global Media', type: 'select', proxies: ['🌍 Outside', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States', 'DIRECT'] },
    { name: '🎞️ Netflix', type: 'select', proxies: ['🎬 Global Media', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States'] },
    { name: '🎵 Spotify', type: 'select', proxies: ['DIRECT', '🎬 Global Media', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States'] },
    { name: '▶️ YouTube', type: 'select', proxies: ['🎬 Global Media', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States'] },
    { name: '🌐 Google', type: 'select', proxies: ['🎬 Global Media', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States'] },
    { name: '🪟 Microsoft', type: 'select', proxies: ['DIRECT', '🌍 Outside'] },
    { name: '✈️ Telegram', type: 'select', proxies: ['🌍 Outside', 'DIRECT', '🇸🇬 Singapore'] },
    { name: '💬 Twitter', type: 'select', proxies: ['🎬 Global Media', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States'] },
    { name: '🏎️ Speedtest', type: 'select', proxies: ['DIRECT', '🇭🇰 Hong Kong', '🇹🇼 Taiwan', '🇸🇬 Singapore', '🇯🇵 Japan', '🇺🇸 United States'] },
    { name: '🛑 AdBlock', type: 'select', proxies: ['REJECT', 'DIRECT'] },
    { name: '🐟 漏网之鱼', type: 'select', proxies: ['🌍 Outside', 'DIRECT'] }
  );

  config['proxy-groups'] = groups;

  // ---- 规则集：name -> blackmatrix7 Clash 路径 ----
  // 注意：blackmatrix7 对大规则集会拆分，X.yaml 只含关键词/IP，域名在 X_Domain.yaml，
  //       完整版是 X_Classical.yaml。Netflix/Apple/GlobalMedia/Proxy/China 必须用 _Classical。
  var RP = {
    AdBlock: 'Advertising/Advertising',
    Hijacking: 'Hijacking/Hijacking',
    Lan: 'Lan/Lan',
    WeChat: 'WeChat/WeChat',
    OpenAI: 'OpenAI/OpenAI',
    Claude: 'Claude/Claude',
    Gemini: 'Gemini/Gemini',
    Copilot: 'Copilot/Copilot',
    Netflix: 'Netflix/Netflix_Classical',
    Spotify: 'Spotify/Spotify',
    YouTube: 'YouTube/YouTube',
    Google: 'Google/Google',
    Telegram: 'Telegram/Telegram',
    Twitter: 'Twitter/Twitter',
    Apple: 'Apple/Apple_Classical',
    Microsoft: 'Microsoft/Microsoft',
    Speedtest: 'Speedtest/Speedtest',
    GlobalMedia: 'GlobalMedia/GlobalMedia_Classical',
    Proxy: 'Proxy/Proxy_Classical',
    ChinaMedia: 'ChinaMedia/ChinaMedia',
    China: 'China/China_Classical'
  };

  var ruleProviders = config['rule-providers'] || {};
  Object.keys(RP).forEach(function (name) {
    ruleProviders[name] = {
      type: 'http',
      behavior: 'classical',
      format: 'yaml',
      url: 'https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash/' + RP[name] + '.yaml',
      path: './ruleset/' + name + '.yaml',
      interval: 43200,
      proxy: '🌍 Outside'
    };
  });
  if (FULL_ADBLOCK) {
    ruleProviders.AdBlockDomain = {
      type: 'http',
      behavior: 'domain',
      format: 'yaml',
      url: 'https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash/Advertising/Advertising_Domain.yaml',
      path: './ruleset/AdBlockDomain.yaml',
      interval: 43200,
      proxy: '🌍 Outside'
    };
  }
  config['rule-providers'] = ruleProviders;

  // ---- 规则：顺序与 ClaudeRules.conf 一致 ----
  // RULE-SET 一律带 no-resolve：规则集里的 IP 规则只匹配直接用 IP 发起的连接，
  // 不会为了匹配 IP 而把每个域名先拿去解析（否则排在第一的 AdBlock 会让所有连接都先查一次 DNS）。
  // 真正需要解析的只留给最后的局域网 IP 和 GEOIP,CN 兜底。
  var rules = [
    'RULE-SET,AdBlock,🛑 AdBlock',
    'RULE-SET,Hijacking,🛑 AdBlock',
    'RULE-SET,Lan,DIRECT',
    'RULE-SET,WeChat,DIRECT',
    'RULE-SET,OpenAI,🤖 AI Suite',
    'RULE-SET,Claude,🤖 AI Suite',
    'RULE-SET,Gemini,🤖 AI Suite',
    'RULE-SET,Copilot,🤖 AI Suite',
    'RULE-SET,Netflix,🎞️ Netflix',
    'RULE-SET,Spotify,🎵 Spotify',
    'RULE-SET,YouTube,▶️ YouTube',
    'RULE-SET,Google,🌐 Google',
    'RULE-SET,Telegram,✈️ Telegram',
    'RULE-SET,Twitter,💬 Twitter',
    'RULE-SET,Apple,🍎 Apple',
    'RULE-SET,Microsoft,🪟 Microsoft',
    'RULE-SET,Speedtest,🏎️ Speedtest',
    'RULE-SET,GlobalMedia,🎬 Global Media',
    'RULE-SET,Proxy,🌍 Outside',
    'RULE-SET,ChinaMedia,📺 China Media',
    'RULE-SET,China,DIRECT'
  ].map(function (r) { return r + ',no-resolve'; });

  if (FULL_ADBLOCK) {
    rules.splice(1, 0, 'RULE-SET,AdBlockDomain,🛑 AdBlock');
  }

  config.rules = rules.concat([
    // 局域网 IP 不带 no-resolve：让指向内网 IP 的自定义域名（如 NAS）也能直连；
    // 紧接着的 GEOIP 本来就要解析，这里不会多一次查询
    'IP-CIDR,10.0.0.0/8,DIRECT',
    'IP-CIDR,100.64.0.0/10,DIRECT',
    'IP-CIDR,127.0.0.0/8,DIRECT',
    'IP-CIDR,172.16.0.0/12,DIRECT',
    'IP-CIDR,192.168.0.0/16,DIRECT',
    'IP-CIDR,224.0.0.0/24,DIRECT',
    'GEOIP,CN,DIRECT',
    'MATCH,🐟 漏网之鱼'
  ]);

  // ---- DNS：不用境外 DoH，同时保留原订阅自带的专属节点解析策略 ----
  var origDns = config.dns || {};
  var myFakeIpFilter = [
    '*.lan', '*.local', '+.local', '+.home.arpa',
    'localhost.ptlogin2.qq.com',
    '+.msftconnecttest.com', '+.msftncsi.com',
    'network-test.debian.org', 'detectportal.firefox.com', 'resolver1.opendns.com',
    '+.srv.nintendo.net', '+.stun.playstation.net',
    'xbox.*.microsoft.com', '+.xboxlive.com',
    '+.battlenet.com.cn', '+.battle.net', '+.blzstatic.cn',
    '+.cmpassport.com', 'id6.me',
    'open.e.189.cn', 'mdn.open.wo.cn', 'opencloud.wostore.cn', 'auth.wosms.cn',
    '+.jegotrip.com.cn', '+.icitymobile.mobi',
    '+.pingan.com.cn', '+.cmbchina.com', '+.cmbchina.com.cn',
    '+.miwifi.com',
    'pool.ntp.org', '+.pool.ntp.org', '+.ntp.org.cn',
    'time.*.com', 'ntp.*.com', 'time.*.apple.com', '+.time.apple.com',
    '+.push.apple.com',
    'PDC._msDCS.*.*', 'DC._msDCS.*.*', 'GC._msDCS.*.*'
  ];

  var mergedFilter = myFakeIpFilter.concat(origDns['fake-ip-filter'] || []).filter(function (v, i, a) {
    return a.indexOf(v) === i;
  });

  config.dns = {
    enable: true,
    ipv6: false,
    'prefer-h3': false,
    'enhanced-mode': 'fake-ip',
    'fake-ip-range': '198.18.0.1/16',
    'fake-ip-filter': mergedFilter,
    'default-nameserver': ['223.5.5.5', '119.29.29.29', '114.114.114.114'],
    nameserver: ['https://doh.pub/dns-query', 'https://dns.alidns.com/dns-query'],
    'proxy-server-nameserver': ['223.5.5.5', '119.29.29.29', '114.114.114.114']
  };

  if (origDns['proxy-server-nameserver-policy']) {
    config.dns['proxy-server-nameserver-policy'] = origDns['proxy-server-nameserver-policy'];
  }

  // ---- 域名嗅探：fake-ip 下 App 直连 IP 时仍能命中 DOMAIN 规则 ----
  config.sniffer = {
    enable: true,
    'force-dns-mapping': true,
    'parse-pure-ip': true,
    'override-destination': false,
    sniff: {
      HTTP: { ports: [80, 8080, 8880], 'override-destination': true },
      TLS: { ports: [443, 8443] },
      QUIC: { ports: [443, 8443] }
    },
    'skip-domain': ['Mijia Cloud', '+.push.apple.com']
  };

  return config;
}
