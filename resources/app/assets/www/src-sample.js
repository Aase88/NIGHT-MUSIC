/* NIGHT MUSIC 本地音源脚本 · 示例
 *
 * 导出对象里可以有三个方法：
 *   search(keyword)  必填。返回数组，每项至少要有 title；
 *                    可选 artist / album / cover / dur(秒) / id 以及任何你自己的字段。
 *   getUrl(track)    选填。返回音频直链（http/https），没有就直接写死 url 字段。
 *   getLyric(track)  选填。返回 LRC 文本。
 *
 * 可用工具：api.http(url, { method, headers, body }) → Promise<string>
 * 想接自己的 API，把下面这段换成你的请求即可。
 */
module.exports = {
  name: '示例音源',

  async search(kw) {
    const url = 'https://songsearch.kugou.com/song_search_v2?keyword=' + encodeURIComponent(kw)
      + '&page=1&pagesize=20&platform=WebFilter&userid=-1&clientver=2000'
      + '&iscorrection=1&privilege_filter=0&filter=10&token=&appid=1014';
    const txt = await api.http(url, { headers: { Referer: 'https://www.kugou.com/' } });
    const d = JSON.parse(txt);
    const clean = v => String(v == null ? '' : v).replace(/<[^>]*>/g, '').trim();
    return ((d.data && d.data.lists) || []).map(x => ({
      id: x.FileHash,
      title: clean(x.SongName),
      artist: clean(x.SingerName),
      album: clean(x.AlbumName),
      cover: String(x.Image || '').replace('{size}', '240').replace(/^http:/, 'https:'),
      dur: x.Duration || 0,
    }));
  },

  async getUrl(t) {
    const txt = await api.http(
      'https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=' + encodeURIComponent(t.id),
      { headers: { Referer: 'https://www.kugou.com/' } });
    const d = JSON.parse(txt);
    if (!d.url) throw new Error('这首需要会员');
    return String(d.url).replace(/^http:/, 'https:');
  },

  async getLyric(t) {
    const s = JSON.parse(await api.http(
      'https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&keyword=&duration=&hash=' + encodeURIComponent(t.id)));
    const c = (s.candidates || [])[0];
    if (!c) return '';
    const j = JSON.parse(await api.http(
      'https://lyrics.kugou.com/download?ver=1&client=pc&id=' + encodeURIComponent(c.id)
      + '&accesskey=' + encodeURIComponent(c.accesskey) + '&fmt=lrc&charset=utf8'));
    if (!j.content) return '';
    const bin = atob(j.content);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  },
};
