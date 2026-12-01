/* 广告字安装教程 · 云服务接入
 * 初始化值来自云服务 activate 返回的 publicConfig（endpoint / oauthRelayBaseUrl / publishableKey）。
 * 提供能力：观看统计（video_views）、留言反馈（feedback），均为免登录匿名可用。
 * 注：SDK 已自托管在 vendor/workbuddy-cloud-sdk.js，避免国内网络加载 jsdelivr 超时。
 */
(function () {
  var PUBLIC_CONFIG = {
    endpoint: 'https://guanggaozi-install.app.workbuddy.host',
    oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
    publishableKey: 'wbpk_FxkYl0HzIlRR4QksGjwf9S_af7YJQRZa60VP2HbQqVNRS3IvRdUXdXk'
  };

  if (!window.WorkBuddyCloud || typeof window.WorkBuddyCloud.createWorkBuddyCloud !== 'function') {
    console.warn('云服务 SDK 未加载，统计与留言暂不可用');
    window.AppCloud = {
      available: false,
      recordView: function () { return Promise.resolve(false); },
      getViewCount: function () { return Promise.resolve(null); },
      getAllViewCounts: function () { return Promise.resolve(null); },
      listFeedback: function () { return Promise.resolve([]); },
      addFeedback: function () { return Promise.resolve({ data: null, error: { message: '云服务未加载' } }); }
    };
    return;
  }

  var cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
    endpoint: PUBLIC_CONFIG.endpoint,
    oauthRelayBaseUrl: PUBLIC_CONFIG.oauthRelayBaseUrl,
    publishableKey: PUBLIC_CONFIG.publishableKey
  });

  /** 一次性查询全部课程观看次数，返回 {slug: count}；失败返回 null。 */
  function getAllViewCounts() {
    return cloud.database.from('video_views').select('slug')
      .then(function (res) {
        if (res.error) throw res.error;
        var m = {};
        (res.data || []).forEach(function (r) {
          m[r.slug] = (m[r.slug] || 0) + 1;
        });
        return m;
      })
      .catch(function (e) {
        console.warn('观看次数查询失败:', e && e.message);
        return null;
      });
  }

  /** 某集累计观看次数；失败返回 null。 */
  function getViewCount(slug) {
    return getAllViewCounts().then(function (m) {
      return m ? (m[slug] || 0) : null;
    });
  }

  /** 上报一次观看（一行记录）。同一浏览器会话内同一集只算一次，失败静默。 */
  function recordView(slug) {
    var key = 'wb_view:' + slug;
    var seen = false;
    try { seen = sessionStorage.getItem(key) === '1'; } catch (e) {}
    if (seen) return Promise.resolve(false);
    try { sessionStorage.setItem(key, '1'); } catch (e) {}
    return cloud.database.from('video_views').insert({ slug: slug }).select()
      .then(function (res) {
        if (res.error) throw res.error;
        return true;
      })
      .catch(function (e) {
        try { sessionStorage.removeItem(key); } catch (err) {}
        console.warn('观看统计上报失败:', e && e.message);
        return false;
      });
  }

  /** 最新留言列表（默认 20 条）。contact 不在前端展示，避免泄露访客联系方式。 */
  function listFeedback(limit) {
    return cloud.database.from('feedback')
      .select('id, message, created_at')
      .order('created_at', { ascending: false })
      .limit(limit || 20)
      .then(function (res) {
        if (res.error) throw res.error;
        // 过滤空记录与刷屏单字，避免空行占据列表
        return (res.data || []).filter(function (r) {
          return r.message && r.message.trim().length >= 5;
        });
      });
  }

  /** 提交留言；返回 { data, error } 由调用方处理。 */
  function addFeedback(message, contact) {
    return cloud.database.from('feedback')
      .insert({ message: message, contact: contact || null })
      .select();
  }

  window.AppCloud = {
    available: true,
    client: cloud,
    config: PUBLIC_CONFIG,
    recordView: recordView,
    getViewCount: getViewCount,
    getAllViewCounts: getAllViewCounts,
    listFeedback: listFeedback,
    addFeedback: addFeedback
  };
})();
