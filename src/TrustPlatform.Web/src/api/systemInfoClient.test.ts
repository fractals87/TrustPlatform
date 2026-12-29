import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSystemInfo } from './systemInfoClient'

describe('getSystemInfo', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('requests only the same-origin BFF endpoint without caching', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        Response.json({
          build: null,
          rawResponse: { status: 'available' },
        }),
      )

    await expect(getSystemInfo()).resolves.toEqual({
      build: null,
      rawResponse: { status: 'available' },
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/system/info',
      expect.objectContaining({
        cache: 'no-store',
        credentials: 'same-origin',
        method: 'GET',
      }),
    )
  })

  it('uses only safe backend error fields and ignores unexpected provider details', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json(
        {
          title: 'System information unavailable',
          status: 502,
          message: 'The SIGN API system information request failed.',
          correlationId: 'safe-correlation',
          providerBody: 'sensitive provider response',
        },
        { status: 502 },
      ),
    )

    await expect(getSystemInfo()).rejects.toMatchObject({
      systemInfoError: {
        message: 'The SIGN API system information request failed.',
        status: 502,
        correlationId: 'safe-correlation',
      },
    })
  })
})
