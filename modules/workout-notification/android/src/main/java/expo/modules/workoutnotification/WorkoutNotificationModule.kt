package expo.modules.workoutnotification

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/**
 * The ongoing "workout in progress" notification. Android animates the chronometer itself
 * (elapsed workout time, or the rest countdown), so it stays live with the app asleep and
 * no foreground service. The channel is created from JS (expo-notifications).
 */
class WorkoutNotificationModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val manager: NotificationManager
    get() = context.getSystemService(NotificationManager::class.java)

  override fun definition() = ModuleDefinition {
    Name("WorkoutNotification")

    Function("show") { options: ShowOptions ->
      show(options)
    }

    Function("hide") {
      manager.cancel(NOTIFICATION_ID)
    }
  }

  private fun show(o: ShowOptions) {
    if (!manager.areNotificationsEnabled()) return
    val tap = Intent(Intent.ACTION_VIEW, Uri.parse(o.url)).apply {
      setPackage(context.packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val pending = PendingIntent.getActivity(
      context,
      0,
      tap,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val notification = Notification.Builder(context, o.channelId)
      .setSmallIcon(smallIcon())
      .setContentTitle(o.title)
      .setContentText(o.text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(true)
      .setWhen(o.whenMs.toLong())
      .setUsesChronometer(true)
      .setChronometerCountDown(o.countDown)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setContentIntent(pending)
      .build()
    manager.notify(NOTIFICATION_ID, notification)
  }

  /** The monochrome icon expo-notifications generates from app.json, else the launcher icon. */
  private fun smallIcon(): Int {
    val id = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    return if (id != 0) id else context.applicationInfo.icon
  }

  companion object {
    private const val NOTIFICATION_ID = 4711
  }
}

class ShowOptions : Record {
  @Field
  val channelId: String = "workout"

  @Field
  val title: String = ""

  @Field
  val text: String = ""

  /** Epoch ms: the workout start (counting up) or the end of the rest (counting down). */
  @Field
  val whenMs: Double = 0.0

  @Field
  val countDown: Boolean = false

  /** Deep link opened on tap. */
  @Field
  val url: String = ""
}
