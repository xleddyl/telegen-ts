import { Methods } from './telegram/autogen-methods'
import axios, { AxiosInstance, AxiosError, AxiosRequestConfig } from 'axios'
import * as FormData from 'form-data'
import { Readable } from 'stream'

type TelegramResponse<T> = {
   ok: boolean
   result?: T
   error_code?: number
   description?: string
}

export type TelegenTSConfig = {
   token: string
   baseURL?: string
   timeout?: number
   retries?: number
   retryDelay?: number
}

export class TelegenTS extends Methods {
   private readonly client: AxiosInstance
   private readonly config: Required<TelegenTSConfig>
   private readonly defaultConfig: Omit<Required<TelegenTSConfig>, 'token'> = {
      baseURL: 'https://api.telegram.org',
      timeout: 30000,
      retries: 3,
      retryDelay: 1000,
   }

   constructor(config: TelegenTSConfig) {
      super()

      this.config = { ...this.defaultConfig, ...config }
      this.validateToken(this.config.token)
      this.client = this.createAxiosInstance()
   }

   private validateToken(token: string): void {
      if (!token || typeof token !== 'string' || !/^\d+:[A-Za-z0-9_-]{35,}$/.test(token)) {
         throw new Error('Invalid bot token format. Expected format: "123456789:ABCdefGHIjklMNOpqrsTUVwxyz"')
      }
   }

   private createAxiosInstance(): AxiosInstance {
      return axios.create({
         baseURL: `${this.config.baseURL}/bot${this.config.token}`,
         timeout: this.config.timeout,
         headers: {
            'User-Agent': 'TelegenTS',
            Accept: 'application/json',
         },
      })
   }

   private async sleep(ms: number): Promise<void> {
      return new Promise((resolve) => setTimeout(resolve, ms))
   }

   private isWebStream(value: unknown): value is ReadableStream {
      return typeof ReadableStream !== 'undefined' && value instanceof ReadableStream
   }

   private isBlob(value: unknown): value is Blob {
      return typeof Blob !== 'undefined' && value instanceof Blob
   }

   private isOneShotStream(value: unknown): boolean {
      return value instanceof Readable || this.isWebStream(value)
   }

   private isFile(value: unknown): boolean {
      return value instanceof Buffer || this.isBlob(value) || this.isOneShotStream(value)
   }

   private isFormData(data: any): boolean {
      return data instanceof FormData || (data && Object.values(data).some((value) => this.isFile(value)))
   }

   private async appendFile(formData: FormData, key: string, value: unknown): Promise<void> {
      if (value instanceof Buffer) {
         formData.append(key, value, { filename: key })
         return
      }

      if (this.isBlob(value)) {
         const name = (value as Blob & { name?: string }).name
         formData.append(key, Buffer.from(await value.arrayBuffer()), {
            filename: name || key,
            ...(value.type && { contentType: value.type }),
         })
         return
      }

      const stream = this.isWebStream(value) ? Readable.fromWeb(value as any) : (value as Readable)
      const hasPath = typeof (stream as Readable & { path?: unknown }).path === 'string'
      formData.append(key, stream, hasPath ? undefined : { filename: key })
   }

   private async formatRequestData(data: any): Promise<any> {
      if (!this.isFormData(data) || data instanceof FormData) {
         return data
      }

      const formData = new FormData()

      for (const [key, value] of Object.entries(data)) {
         if (value === undefined || value === null) continue

         if (this.isFile(value)) {
            await this.appendFile(formData, key, value)
         } else if (typeof value === 'object') {
            formData.append(key, JSON.stringify(value))
         } else {
            formData.append(key, String(value))
         }
      }

      return formData
   }

   private requestTimeout(methodName: string, data: any): number | undefined {
      const pollingTimeout = methodName === 'getUpdates' ? Number(data?.timeout) : NaN

      if (!Number.isFinite(pollingTimeout) || pollingTimeout <= 0) {
         return undefined
      }

      return (this.client.defaults.timeout ?? this.config.timeout) + pollingTimeout * 1000
   }

   private handleError(error: unknown, methodName: string): never {
      if (axios.isAxiosError(error)) {
         const axiosError = error as AxiosError<TelegramResponse<any>>

         const telegramError = {
            method: methodName,
            error: {
               code: axiosError.response?.data?.error_code || axiosError.response?.status || 500,
               description: axiosError.response?.data?.description || axiosError.message,
               response: axiosError.response?.data,
               request: {
                  url: axiosError.config?.url,
                  method: axiosError.config?.method,
                  data: axiosError.config?.data,
               },
            },
         }

         throw telegramError
      }

      throw {
         method: methodName,
         error: {
            code: 500,
            description: error instanceof Error ? error.message : 'Unknown error occurred',
         },
      }
   }

   public async makeRequest(methodName: string, body?: any, extra?: any): Promise<any> {
      let lastError: unknown
      const payload = body === undefined && extra === undefined ? undefined : { ...body, ...extra }
      const canRetry = !(payload && Object.values(payload).some((value) => this.isOneShotStream(value)))
      const attempts = canRetry ? this.config.retries : 1
      const timeout = this.requestTimeout(methodName, payload)

      for (let attempt = 1; attempt <= attempts; attempt++) {
         try {
            const data = await this.formatRequestData(payload)
            const config: AxiosRequestConfig = {
               method: body === undefined ? 'get' : 'post',
               url: `/${methodName}`,
               ...(data && { data }),
               ...(timeout !== undefined && { timeout }),
            }

            if (data instanceof FormData) {
               config.headers = data.getHeaders()
            }

            const response = await this.client.request<TelegramResponse<any>>(config)

            if (!response.data.ok) {
               throw new Error(response.data.description || 'Unknown Telegram API error')
            }

            return response.data.result
         } catch (error) {
            lastError = error

            if (axios.isAxiosError(error) && error.response?.status && error.response.status < 500) {
               break
            }

            if (attempt < attempts) {
               await this.sleep(this.config.retryDelay * attempt)
               continue
            }

            break
         }
      }

      return this.handleError(lastError, methodName)
   }

   /**
    * Get the current bot information
    */
   public async getMe(): Promise<any> {
      return this.makeRequest('getMe')
   }

   /**
    * Test the bot's auth token
    */
   public async testConnection(): Promise<boolean> {
      try {
         await this.getMe()
         return true
      } catch {
         return false
      }
   }

   /**
    * Get the base API URL being used
    */
   public getBaseUrl(): string {
      return this.config.baseURL
   }

   /**
    * Update the request timeout
    */
   public setTimeout(timeout: number): void {
      this.client.defaults.timeout = timeout
   }
}
