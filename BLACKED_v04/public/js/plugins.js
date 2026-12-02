(() => {
  const list = document.getElementById('pluginList');
  const count = document.getElementById('pluginCount');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  async function request(url, options={}) {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Request failed');
    return data;
  }
  async function act(action, filename) {
    try {
      await request('/api/plugins/' + action, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({filename})
      });
      await refresh();
    } catch (error) { alert(error.message); }
  }
  async function clearLog(filename) {
    try {
      await request('/api/plugins/clear-log', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({filename})
      });
      await refresh();
    } catch (error) { alert(error.message); }
  }
  function render(plugins) {
    count.textContent = plugins.length + ' plugin file(s)';
    if (!plugins.length) {
      list.innerHTML = '<div class="empty">No Python plugins found. Add a .py file to BLACKED_v04/vibrator-plugins, then refresh.</div>';
      return;
    }
    list.innerHTML = plugins.map(plugin => {
      const running = plugin.status === 'running' || plugin.status === 'starting' || plugin.status === 'stopping';
      const statusClass = plugin.status === 'running' ? 'running' : (plugin.status === 'error' ? 'failed' : '');
      const status = plugin.status.toUpperCase();
      const log = plugin.logs ? esc(plugin.logs) : 'No output yet.';
      return '<article class="plugin-card">' +
        '<div class="plugin-card-head"><div><h2>' + esc(plugin.filename) + '</h2><span class="plugin-status ' + statusClass + '">' + status + '</span>' +
        (plugin.pid ? '<span class="plugin-pid">PID ' + esc(plugin.pid) + '</span>' : '') + '</div>' +
        '<div class="plugin-actions">' +
        (running ? '<button class="btn danger" data-action="stop" data-file="' + esc(plugin.filename) + '">STOP</button>' :
          '<button class="btn" data-action="start" data-file="' + esc(plugin.filename) + '">START</button>') +
        '<button class="btn ghost" data-action="clear-log" data-file="' + esc(plugin.filename) + '">CLEAR LOG</button></div></div>' +
        (plugin.error ? '<p class="plugin-error">' + esc(plugin.error) + '</p>' : '') +
        '<pre class="plugin-log">' + log + '</pre></article>';
    }).join('');
    list.querySelectorAll('button[data-action]').forEach(button => {
      button.addEventListener('click', () => {
        const action = button.dataset.action, filename = button.dataset.file;
        if (action === 'clear-log') clearLog(filename); else act(action, filename);
      });
    });
  }
  async function refresh() {
    try { const data = await request('/api/plugins'); render(data.plugins || []); }
    catch (error) { list.innerHTML = '<div class="empty plugin-error">' + esc(error.message) + '</div>'; }
  }
  refresh();
  setInterval(refresh, 2500);
})();