# Telegen-TS

A simple and effective library that solely provides an implementation of the official [Telegram Bot API](https://core.telegram.org/bots/api).

-  Current version: [**Bot API 9.5**](https://core.telegram.org/bots/api#march-1-2026) (_March 1, 2026_)

## 📚 Docs

This module doesn't need much documentation as all the infos can be retrieved from the official telegram's docs: <https://core.telegram.org/bots/api>

However all the methods and types are well documented within the editor's linter 😉

## 💡 How does Telegen-TS works?

EASY! Telegen works by scraping all the important info relative to methods and types from the official API page (cited above). Then it autogenerates (_telegram + autogen = telegen_ eheheh) two files:

-  [autogen-methods.ts](./src/core/telegram/autogen-methods.ts) contains the abstract class `Methods`, containing all the methods
   -  `TelegenTS` extends `Methods`
   -  all the methods simply call `Methods.makeRequest(...)` with the right parameters
   -  `makeRequest` is an abstract method that is then implemented in`TelegenTS`
-  [autogen-types.ts](./src/core/telegram/autogen-types.ts) containing TypeScript's interfaces
   -  used in `Methods` for defining the types for parameters

Finally we have the most importante piece of the puzzle: [translator.ts](./src/utils/translator.ts)\
This is the file that manages the scraping and the translation of the API

## ⚙️ Installation

```cli
npm install @xleddyl/telegen-ts
```

## 💻 Usage

First import `@xleddyl/telegen-ts` into your project

```ts
import { TelegenTS, Types } from '@xleddyl/telegen-ts'

const bot = new TelegenTS({ token: TOKEN })
```

And you are pretty much ready to go now. Here I just leave a small recap on what is exported from this library:

-  `TelegenTS` is a class from which all the [available methods](https://core.telegram.org/bots/api#available-methods) can be called (alongside with the ones explained [here](https://core.telegram.org/bots/api#getting-updates))
-  `Types` contains all the [available types](https://core.telegram.org/bots/api#available-types) used as return values/function parameters (alongside with the ones explained [here](https://core.telegram.org/bots/api#getting-updates))
   -  suitable for type casting in TypeScript
   -  note: for return types manual inference is required 🤧 (read the docs to determine the return type of methods)

## 🧪 Examples

### Get the latest message sent to the bot and respond with the same text

```ts
import { TelegenTS, Types } from '@xleddyl/telegen-ts'
const bot = new TelegenTS({ token: '1234567890:ASDFGHJKL' })

const update = (await bot.getUpdates()).pop() // .pop() to get only the last message
const msg = update.message
if (msg !== undefined) {
   await bot.sendMessage(msg.text, msg.chat.id, { reply_to_message_id: msg.message_id })
}
```

### Very simple and dumb polling mechanism

```ts
import { TelegenTS, Types } from '@xleddyl/telegen-ts'
const bot = new TelegenTS({ token: '1234567890:ASDFGHJKL' })

async function poll(callbackfn: (updates: Types.Update[]) => Promise<void>) {
   let lastUpdateId = 0
   while (1) {
      try {
         const updates: Types.Update[] = await bot.getUpdates({ offset: lastUpdateId })
         if (updates === undefined) break
         if (updates.length === 0) continue
         lastUpdateId = updates[updates.length - 1].update_id + 1
         await callbackfn(updates)
      } catch (e) {
         console.log(e)
         return
      }
   }
}

async function handler(update: Update[]) {
   try {
      for (const update of updates) {
         const msg = update.message
         if (msg === undefined) continue
         await bot.sendMessage('ciao', msg.chat.id, { reply_to_message_id: msg.message_id })
      }
   } catch (e) {
      console.log(e)
   }
}

poll(handler)
```

### Sending a media file

Whenever the API accepts an `InputFile`, you can pass a Node `Readable` stream (for example `fs.createReadStream(path)`), a `Buffer`, a `Blob`/`File` or a web `ReadableStream`. The request is sent as `multipart/form-data`.

```ts
import * as fs from 'fs'

await bot.sendPhoto({ chat_id: msg.chat.id, photo: fs.createReadStream('./testimg.png') })
await bot.sendVideo({ chat_id: msg.chat.id, video: new File([buffer], 'clip.mp4', { type: 'video/mp4' }) }, { supports_streaming: true })
```

A request that uploads a stream is not retried, because a stream can be read only once. Use a `Buffer` or a `Blob` if you need retries.

### Long polling

When you call `getUpdates` with a `timeout`, the HTTP timeout of that request is extended by the same amount, so long polling works with the default config.

```ts
const updates = await bot.getUpdates<Types.Update[]>({ offset, timeout: 50 })
```

---

And that's pretty much it!! 🥳\
Happy botting! 🤖
