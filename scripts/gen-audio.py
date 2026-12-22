"""用 edge-tts 產生日語語音(只補還沒有的檔案):python scripts/gen-audio.py"""
import asyncio, json, os
import edge_tts

VOICE, MALE = "ja-JP-NanamiNeural", "ja-JP-KeitaNeural"
items = json.load(open("content/audio-list.json", encoding="utf8"))
sem = asyncio.Semaphore(8)
failed = []

async def one(id_, text):
    out = f"public/audio/{id_}.mp3"
    if os.path.exists(out) and os.path.getsize(out) > 1000:
        return
    async with sem:
        for n in range(4):
            try:
                await edge_tts.Communicate(text["m"] if isinstance(text, dict) else text, MALE if isinstance(text, dict) else VOICE, rate="-10%").save(out + ".tmp")
                os.replace(out + ".tmp", out)
                return
            except Exception as e:
                err = e
                await asyncio.sleep(1 + n * 2)
        failed.append((text, str(err)))

async def main():
    await asyncio.gather(*(one(k, v) for k, v in items.items()))
    for f in os.listdir("public/audio"):  # 清掉已經不用的語音
        if f.split(".")[0] not in items:
            os.remove("public/audio/" + f)
    fs = [os.path.getsize("public/audio/" + f) for f in os.listdir("public/audio")]
    print("完成", len(fs), "個,共", round(sum(fs) / 1e6, 1), "MB,失敗", failed)

asyncio.run(main())
