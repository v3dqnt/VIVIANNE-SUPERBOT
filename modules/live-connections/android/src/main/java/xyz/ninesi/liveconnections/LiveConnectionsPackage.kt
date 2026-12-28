package xyz.ninesi.liveconnections

import android.app.Application
import android.content.Context
import com.facebook.react.modules.network.OkHttpClientProvider
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import java.util.concurrent.TimeUnit

/** Longer than a slow phone needs to send what is under way, shorter than anybody waits. */
private const val PING_SECONDS = 15L

/**
 * A phone changes networks without telling the other end, and React Native goes on using the connection from before:
 * every request on it waits until its own time is up. With pings, one that gives no answer is closed and the next
 * request opens another.
 */
class LiveConnectionsPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(
      object : ApplicationLifecycleListener {
        override fun onCreate(application: Application) {
          OkHttpClientProvider.setOkHttpClientFactory {
            OkHttpClientProvider.createClientBuilder(application)
              .pingInterval(PING_SECONDS, TimeUnit.SECONDS)
              .connectTimeout(PING_SECONDS, TimeUnit.SECONDS)
              .build()
          }
        }
      },
    )
}
