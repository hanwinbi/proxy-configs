// ============================================================
// FlClash 覆写脚本：统一 Loon / Quantumult X 策略组与分流规则
// 用法：
//   1. 工具 → 进阶配置 → 覆写脚本 → 新建 → 粘贴全部内容（或通过 URL 导入）
//   2. 配置 → 订阅卡片 ⋮ → 更多 → 覆写 → 模式选「脚本」→ 勾选本脚本
//   3. 用覆写页的「预览」确认策略组、规则和节点分拣结果
// 说明：只接管 proxy-groups / rule-providers / rules / dns / sniffer，
//       不碰订阅里的 proxies、proxy-providers、端口、TUN，
//       并自动保留原订阅自带的专属节点 DNS 解析策略。
// ============================================================

function main(config) {
  config = config || {};

  // ---- 可选开关 ----
  // 1. 是否启用 blackmatrix7 完整广告域名库（约 29 万条，与 QX 的 Advertising.list 一致）。
  //    默认关闭：完整库会拦截 edith-seb/lng.xiaohongshu.com 等，可能导致小红书图片、评论转圈；
  //    关闭时只用 Advertising.yaml 里的关键词和 IP 规则。
  var FULL_ADBLOCK = false;

  // 2. 自定义置顶规则（优先于远程规则集；私人内网/NAS 等域名可自行在此追加）
  //    例：'DOMAIN,nas.example.com,DIRECT' / 'DOMAIN,emby.example.com,🌍 Outside'
  var CUSTOM_RULES = [];

  var URL_204 = 'http://cp.cloudflare.com/generate_204';
  var ICON_BASE = 'https://cdn.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/';

  // ---- 策略组名称 ----
  var G = {
    OUTSIDE: '🌍 Outside',
    AUTO: '⚡ 自动选择',
    AI: '🤖 AI Suite',
    GOOGLE: '🌐 Google',
    YOUTUBE: '▶️ YouTube',
    TELEGRAM: '✈️ Telegram',
    TWITTER: '💬 Twitter',
    NETFLIX: '🎞️ Netflix',
    SPOTIFY: '🎵 Spotify',
    GMEDIA: '🎬 Global Media',
    CMEDIA: '📺 China Media',
    APPLE: '🍎 Apple',
    MICROSOFT: '🪟 Microsoft',
    SPEEDTEST: '🏎️ Speedtest',
    ADBLOCK: '🛑 AdBlock',
    FALLBACK: '🐟 漏网之鱼',
    HK: '🇭🇰 Hong Kong',
    TW: '🇹🇼 Taiwan',
    SG: '🇸🇬 Singapore',
    JP: '🇯🇵 Japan',
    US: '🇺🇸 United States',
    OTHER: '🗺️ Other'
  };

  var ALL_REGIONS = [G.HK, G.TW, G.SG, G.JP, G.US];
  var BUILTIN_SET = {
    DIRECT: true,
    REJECT: true,
    'REJECT-DROP': true,
    PASS: true,
    COMPATIBLE: true
  };

  // ---- 节点筛选正则（RE2 与 JS 通用，不使用前瞻语法） ----
  // 排除 >1x 高倍率（不误杀 0.1x / 0.2x / 0.5x / 1x）及机场信息节点
  var JUNK_PATTERN = '(?:^|[^0-9.])(?:1\\.[1-9]\\d*|[2-9](?:\\.\\d+)?|[1-9]\\d+(?:\\.\\d+)?)[xX×倍]|' +
    '到期|重置|剩余|流量|官网|套餐|过期|维护|故障|邀请|返利|通知|频道';
  var MITM_PATTERN = 'MITM';

  var REGION_PATTERNS = {
    HK: '🇭🇰|香港|hong\\s*kong|\\bhk\\b',
    TW: '🇹🇼|台湾|台灣|台北|新北|彰化|taiwan|\\btw\\b',
    SG: '🇸🇬|新加坡|狮城|獅城|singapore|\\bsg\\b',
    JP: '🇯🇵|日本|东京|東京|大阪|埼玉|japan|\\bjp\\b',
    US: '🇺🇸|美国|美國|洛杉矶|洛杉磯|圣何塞|聖何塞|西雅图|西雅圖|硅谷|芝加哥|达拉斯|united\\s*states|\\bstates\\b|american|\\bus\\b'
  };

  var ALL_REGION_PATTERN = [
    REGION_PATTERNS.HK,
    REGION_PATTERNS.TW,
    REGION_PATTERNS.SG,
    REGION_PATTERNS.JP,
    REGION_PATTERNS.US
  ].join('|');

  var ALL_NAMES = Object.keys(G).map(function (k) { return G[k]; });
  var BUILTIN_PATTERN = 'DIRECT|REJECT|REJECT-DROP|PASS|COMPATIBLE';
  var SELF_PATTERN = '^(' + ALL_NAMES.join('|') + '|' + BUILTIN_PATTERN + ')$';

  // provider / 预览模式使用的 RE2 排除规则
  var RE2_EX_MAIN = '(?i)(' + JUNK_PATTERN + '|' + MITM_PATTERN + '|' + SELF_PATTERN + ')';
  var RE2_EX_OTHER = '(?i)(' + JUNK_PATTERN + '|' + ALL_REGION_PATTERN + '|' + SELF_PATTERN + ')';

  var providers = Object.keys(config['proxy-providers'] || {});
  var proxyNames = (config.proxies || [])
    .map(function (p) { return p && p.name; })
    .filter(function (name) { return typeof name === 'string' && name.length > 0; });

  // 当订阅直接内联 proxies（绝大多数机场订阅，如 YKK/pqjc）时，在 JS 中精确分拣节点：
  // 1. 与 Loon 一致：MITM 节点从 Auto 和新加坡等常规地区中排除，统一归入 Other
  // 2. 自动跳过空地区分组，避免 Mihomo 因空策略组报错
  var useExactProxyList = providers.length === 0 && proxyNames.length > 0;

  var regionMeta = [
    { key: 'HK', name: G.HK, icon: 'Hong_Kong.png', pattern: REGION_PATTERNS.HK },
    { key: 'TW', name: G.TW, icon: 'Taiwan.png', pattern: REGION_PATTERNS.TW },
    { key: 'SG', name: G.SG, icon: 'Singapore.png', pattern: REGION_PATTERNS.SG },
    { key: 'JP', name: G.JP, icon: 'Japan.png', pattern: REGION_PATTERNS.JP },
    { key: 'US', name: G.US, icon: 'United_States.png', pattern: REGION_PATTERNS.US }
  ];

  var nodeBuckets = {
    AUTO: [],
    HK: [],
    TW: [],
    SG: [],
    JP: [],
    US: [],
    OTHER: []
  };

  if (useExactProxyList) {
    var reJunk = new RegExp(JUNK_PATTERN, 'i');
    var reMitm = new RegExp(MITM_PATTERN, 'i');
    var regionRegexes = regionMeta.map(function (m) {
      return { key: m.key, re: new RegExp(m.pattern, 'i') };
    });

    proxyNames.forEach(function (name) {
      if (reJunk.test(name)) {
        return;
      }
      // MITM 专用节点仅放入 Other（与 Loon 一致），不进入 Auto 与常规地区组
      if (reMitm.test(name)) {
        nodeBuckets.OTHER.push(name);
        return;
      }

      nodeBuckets.AUTO.push(name);

      var matchedKeys = [];
      regionRegexes.forEach(function (item) {
        if (item.re.test(name)) {
          matchedKeys.push(item.key);
        }
      });

      if (matchedKeys.length === 1) {
        nodeBuckets[matchedKeys[0]].push(name);
      } else {
        // 非五大主要地区，或同时命中多个地区关键字的特殊中转节点 -> 归入 Other
        nodeBuckets.OTHER.push(name);
      }
    });

    // 极端兜底：防止所有节点均被过滤导致 Auto 为空
    if (nodeBuckets.AUTO.length === 0) {
      nodeBuckets.AUTO = proxyNames.slice();
    }
  }

  // ---- 构建节点测速 / 地区分组 ----
  function makeSource(group, filterPattern, excludePattern) {
    if (providers.length > 0) {
      group.use = providers;
      if (proxyNames.length > 0) {
        group['include-all-proxies'] = true;
      }
    } else {
      group['include-all'] = true;
    }
    if (filterPattern) {
      group.filter = '(?i)(' + filterPattern + ')';
    }
    if (excludePattern) {
      group['exclude-filter'] = excludePattern;
    }
    return group;
  }

  function makeUrlTest(name, iconFile, exactList, filterPattern) {
    var group = {
      name: name,
      type: 'url-test',
      url: URL_204,
      interval: 1800,
      tolerance: 50,
      lazy: true,
      icon: ICON_BASE + iconFile
    };
    if (useExactProxyList) {
      group.proxies = exactList;
      return group;
    }
    return makeSource(group, filterPattern, RE2_EX_MAIN);
  }

  var activeGroupSet = {};
  function registerGroup(group) {
    activeGroupSet[group.name] = true;
    return group;
  }

  var autoGroup = registerGroup(makeUrlTest(G.AUTO, 'Auto.png', nodeBuckets.AUTO, null));

  var regionGroups = [];
  regionMeta.forEach(function (m) {
    if (useExactProxyList && nodeBuckets[m.key].length === 0) {
      return;
    }
    regionGroups.push(registerGroup(makeUrlTest(m.name, m.icon, nodeBuckets[m.key], m.pattern)));
  });

  if (!useExactProxyList || nodeBuckets.OTHER.length > 0) {
    var otherGroup = {
      name: G.OTHER,
      type: 'select',
      icon: ICON_BASE + 'World_Map.png'
    };
    if (useExactProxyList) {
      otherGroup.proxies = nodeBuckets.OTHER;
    } else {
      makeSource(otherGroup, null, RE2_EX_OTHER);
      // provider 模式下若无非五大地区节点，保留 DIRECT 兜底防止空组报错
      otherGroup.proxies = ['DIRECT'];
    }
    regionGroups.push(registerGroup(otherGroup));
  }

  // ---- 构建业务策略组（顺序与 Loon / QX 对齐：核心与高频业务在前，地区节点组在后） ----
  var serviceDefs = [
    {
      name: G.OUTSIDE,
      icon: 'Global.png',
      proxies: [G.AUTO].concat(ALL_REGIONS, [G.OTHER, 'DIRECT'])
    },
    {
      // 与 Loon & QX (ClaudeRules) 同步：默认美区，顺位美/新/日/台，不含香港防 403
      name: G.AI,
      icon: 'AI.png',
      proxies: [G.US, G.SG, G.JP, G.TW, G.OTHER, G.OUTSIDE]
    },
    {
      // 与 Loon 同步：直连 Outside，不套娃 Global Media
      name: G.GOOGLE,
      icon: 'Google_Search.png',
      proxies: [G.OUTSIDE].concat(ALL_REGIONS)
    },
    {
      name: G.YOUTUBE,
      icon: 'YouTube.png',
      proxies: [G.GMEDIA, G.OUTSIDE].concat(ALL_REGIONS)
    },
    {
      // 参照 Loon：新加坡置于前列（DC5 亚太主力），DIRECT 置末并补全地区
      name: G.TELEGRAM,
      icon: 'Telegram_X.png',
      proxies: [G.OUTSIDE, G.SG, G.HK, G.TW, G.JP, G.US, 'DIRECT']
    },
    {
      name: G.TWITTER,
      icon: 'Twitter.png',
      proxies: [G.OUTSIDE].concat(ALL_REGIONS)
    },
    {
      name: G.NETFLIX,
      icon: 'Netflix.png',
      proxies: [G.GMEDIA, G.OUTSIDE].concat(ALL_REGIONS)
    },
    {
      name: G.SPOTIFY,
      icon: 'Spotify.png',
      proxies: ['DIRECT', G.GMEDIA, G.OUTSIDE].concat(ALL_REGIONS)
    },
    {
      name: G.GMEDIA,
      icon: 'ForeignMedia.png',
      proxies: [G.OUTSIDE].concat(ALL_REGIONS, ['DIRECT'])
    },
    {
      // 参照 Loon 补齐五大地区，便于解锁港澳台等地区内容
      name: G.CMEDIA,
      icon: 'DomesticMedia.png',
      proxies: ['DIRECT', G.OUTSIDE].concat(ALL_REGIONS)
    },
    {
      name: G.APPLE,
      icon: 'Apple.png',
      proxies: ['DIRECT', G.OUTSIDE].concat(ALL_REGIONS)
    },
    {
      // 参照 Loon 补齐五大地区
      name: G.MICROSOFT,
      icon: 'Microsoft.png',
      proxies: ['DIRECT', G.OUTSIDE].concat(ALL_REGIONS)
    },
    {
      name: G.SPEEDTEST,
      icon: 'Speedtest.png',
      proxies: ['DIRECT', G.OUTSIDE].concat(ALL_REGIONS, [G.OTHER])
    },
    {
      name: G.ADBLOCK,
      icon: 'Advertising.png',
      proxies: ['REJECT', 'REJECT-DROP', 'DIRECT']
    },
    {
      // 参照 Loon & QX 补齐自动选择与五大地区
      name: G.FALLBACK,
      icon: 'Round_Robin.png',
      proxies: [G.OUTSIDE, 'DIRECT', G.AUTO].concat(ALL_REGIONS)
    }
  ];

  // 先注册所有业务策略组名称，再过滤掉实际不存在的空地区组引用
  serviceDefs.forEach(function (def) {
    activeGroupSet[def.name] = true;
  });

  var serviceGroups = serviceDefs.map(function (def) {
    var seen = {};
    var filtered = def.proxies.filter(function (target) {
      if (seen[target]) {
        return false;
      }
      seen[target] = true;
      return Boolean(BUILTIN_SET[target] || activeGroupSet[target]);
    });
    return {
      name: def.name,
      type: 'select',
      icon: ICON_BASE + def.icon,
      proxies: filtered.length > 0 ? filtered : ['DIRECT']
    };
  });

  // 最终展示顺序：Outside → ⚡ 自动选择 → 各业务组 → 地区节点组（HK/TW/SG/JP/US/Other）
  var groups = [serviceGroups[0], autoGroup]
    .concat(serviceGroups.slice(1))
    .concat(regionGroups);

  config['proxy-groups'] = groups;

  // ---- 规则集：blackmatrix7 Clash（主规则）+ MetaCubeX AI 补全 ----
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
      proxy: G.OUTSIDE
    };
  });

  // 补全 Grok / Perplexity / Cursor / AI Studio 等主流海外 AI 域名（与 Loon 的 AI.list 覆盖面一致）
  ruleProviders.AIExtra = {
    type: 'http',
    behavior: 'domain',
    format: 'mrs',
    url: 'https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/category-ai-!cn.mrs',
    path: './ruleset/AIExtra.mrs',
    interval: 43200,
    proxy: G.OUTSIDE
  };

  if (FULL_ADBLOCK) {
    ruleProviders.AdBlockDomain = {
      type: 'http',
      behavior: 'domain',
      format: 'yaml',
      url: 'https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash/Advertising/Advertising_Domain.yaml',
      path: './ruleset/AdBlockDomain.yaml',
      interval: 43200,
      proxy: G.OUTSIDE
    };
  }
  config['rule-providers'] = ruleProviders;

  // ---- 规则：精确规则优先于宽泛规则，顺序与 QX / Loon 对齐 ----
  // classical RULE-SET 一律带 no-resolve：规则集里的 IP 规则只匹配直接用 IP 发起的连接，
  // 不会为了匹配 IP 而把每个域名先拿去解析（否则排在第一的 AdBlock 会让所有连接都先查一次 DNS）。
  // 真正需要解析的只留给最后的局域网 IP 和 GEOIP,CN 兜底。
  var rules = CUSTOM_RULES.slice();

  rules.push('RULE-SET,AdBlock,' + G.ADBLOCK + ',no-resolve');
  if (FULL_ADBLOCK) {
    rules.push('RULE-SET,AdBlockDomain,' + G.ADBLOCK);
  }
  rules.push('RULE-SET,Hijacking,' + G.ADBLOCK + ',no-resolve');
  rules.push('RULE-SET,Lan,DIRECT,no-resolve');
  rules.push('RULE-SET,WeChat,DIRECT,no-resolve');

  // AI 规则必须在 Google / Microsoft 之前（Gemini / Copilot 域名归属优先）
  rules.push('RULE-SET,OpenAI,' + G.AI + ',no-resolve');
  rules.push('RULE-SET,Claude,' + G.AI + ',no-resolve');
  rules.push('RULE-SET,Gemini,' + G.AI + ',no-resolve');
  rules.push('RULE-SET,Copilot,' + G.AI + ',no-resolve');
  rules.push('RULE-SET,AIExtra,' + G.AI);

  // 具体应用与流媒体规则（YouTube 在 Google 之前）
  rules.push('RULE-SET,Netflix,' + G.NETFLIX + ',no-resolve');
  rules.push('RULE-SET,Spotify,' + G.SPOTIFY + ',no-resolve');
  rules.push('RULE-SET,YouTube,' + G.YOUTUBE + ',no-resolve');
  rules.push('RULE-SET,Google,' + G.GOOGLE + ',no-resolve');
  rules.push('RULE-SET,Telegram,' + G.TELEGRAM + ',no-resolve');
  rules.push('RULE-SET,Twitter,' + G.TWITTER + ',no-resolve');
  rules.push('RULE-SET,Apple,' + G.APPLE + ',no-resolve');
  rules.push('RULE-SET,Microsoft,' + G.MICROSOFT + ',no-resolve');
  rules.push('RULE-SET,Speedtest,' + G.SPEEDTEST + ',no-resolve');

  // 宽泛境外 / 国内媒体 / 大陆兜底
  rules.push('RULE-SET,GlobalMedia,' + G.GMEDIA + ',no-resolve');
  rules.push('RULE-SET,Proxy,' + G.OUTSIDE + ',no-resolve');
  rules.push('RULE-SET,ChinaMedia,' + G.CMEDIA + ',no-resolve');
  rules.push('RULE-SET,China,DIRECT,no-resolve');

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
    'MATCH,' + G.FALLBACK
  ]);

  // ---- DNS：不用境外 DoH，同时保留原订阅自带的专属节点解析策略 ----
  var origDns = config.dns || {};
  var myFakeIpFilter = [
    '*.lan', '*.local', '+.local', '+.home.arpa',
    'localhost.ptlogin2.qq.com', 'localhost.*.qq.com',
    'cable.auth.com', 'passenger.t3go.cn',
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
