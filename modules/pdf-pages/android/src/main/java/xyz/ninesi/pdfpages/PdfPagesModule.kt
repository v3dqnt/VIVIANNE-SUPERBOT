package xyz.ninesi.pdfpages

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/** A page wider than this in pixels takes more memory than it is worth on a phone. */
private const val MOST_WIDE = 2400
private const val MOST_HIGH = 6000

/** Draws the pages of a PDF with Android's own renderer. */
class PdfPagesModule : Module() {
  private fun <T> open(uri: String, use: (PdfRenderer) -> T): T {
    val file = File(requireNotNull(Uri.parse(uri).path))
    return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { from ->
      PdfRenderer(from).use(use)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("PdfPages")

    /** Height divided by width of every page. */
    AsyncFunction("shapes") { uri: String ->
      open(uri) { pdf ->
        (0 until pdf.pageCount).map { i -> pdf.openPage(i).use { it.height.toDouble() / it.width } }
      }
    }

    /** Draws one page into the picture file `into`. */
    AsyncFunction("draw") { uri: String, page: Int, width: Int, into: String ->
      open(uri) { pdf ->
        pdf.openPage(page).use { p ->
          val wide = width.coerceIn(1, MOST_WIDE)
          val high = (wide.toLong() * p.height / p.width).coerceIn(1, MOST_HIGH.toLong()).toInt()
          val picture = Bitmap.createBitmap(wide, high, Bitmap.Config.ARGB_8888)
          try {
            // A page without a background is paper.
            picture.eraseColor(Color.WHITE)
            p.render(picture, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            File(requireNotNull(Uri.parse(into).path)).outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
          } finally {
            picture.recycle()
          }
        }
      }
    }
  }
}
