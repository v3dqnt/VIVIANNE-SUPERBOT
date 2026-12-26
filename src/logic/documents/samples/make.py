"""Makes the sample files the tests read, with the libraries most programs use. `python make.py <folder>`; needs
openpyxl, python-docx, python-pptx, Pillow and reportlab. All names and numbers in them are invented."""
import datetime
import io
import sys
from pathlib import Path

from docx import Document
from docx.shared import Inches
from openpyxl import Workbook
from openpyxl.styles import Font
from PIL import Image, ImageDraw
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE
from pptx.enum.shapes import MSO_SHAPE
from pptx.util import Inches as In, Pt
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

to = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent)


def picture(w=240, h=120):
    img = Image.new("RGB", (w, h), "#1f3a5f")
    d = ImageDraw.Draw(img)
    for i, v in enumerate([40, 70, 55, 95]):
        d.rectangle([20 + i * 52, h - v, 56 + i * 52, h - 8], fill="#e9b44c")
    out = io.BytesIO()
    img.save(out, "PNG")
    out.seek(0)
    return out


def sheet():
    book = Workbook()
    s = book.active
    s.title = "Budget"
    s.append(["Item", "When", "Cost", "Share", "Paid"])
    for c in s[1]:
        c.font = Font(bold=True)
    rows = [("Venue", datetime.date(2027, 1, 9), 125000, 0.5, True), ("Food, for 80", datetime.date(2027, 1, 10), 87500.5, 0.35, False), ("Music", datetime.date(2027, 2, 1), 37500, 0.15, True)]
    for r in rows:
        s.append(r)
    for r in s.iter_rows(min_row=2, max_row=4):
        r[1].number_format = "dd/mm/yyyy"
        r[2].number_format = "[$₹-4009]#,##,##0.00"
        r[3].number_format = "0%"
    s["G7"] = "Far away"
    second = book.create_sheet("Guests")
    second.append(["Name", "Coming"])
    for i in range(1, 60):
        second.append([f"Guest {i}", "Yes" if i % 3 else "No"])
    hidden = book.create_sheet("Secret")
    hidden["A1"] = "not shown"
    hidden.sheet_state = "hidden"
    book.save(to / "sample.xlsx")


def words():
    d = Document()
    d.add_heading("Trip to Hampi", 0)
    p = d.add_paragraph("Two days, ")
    p.add_run("three people").bold = True
    p.add_run(" and ")
    p.add_run("one car").italic = True
    p.add_run(".")
    d.add_heading("What to bring", 1)
    d.add_paragraph("Water", style="List Bullet")
    d.add_paragraph("Two litres each", style="List Bullet 2")
    d.add_paragraph("Hats", style="List Bullet")
    d.add_heading("Plan", 2)
    d.add_paragraph("Leave at six", style="List Number")
    d.add_paragraph("Breakfast on the way", style="List Number")
    t = d.add_table(rows=1, cols=3)
    t.style = "Table Grid"
    for c, x in zip(t.rows[0].cells, ["Day", "Place", "Hours"]):
        c.text = x
    for r in [("Sat", "Virupaksha temple", "3"), ("Sun", "Vittala temple", "4")]:
        for c, x in zip(t.add_row().cells, r):
            c.text = x
    d.add_picture(picture(), width=Inches(3))
    d.add_paragraph("See you there.")
    d.save(to / "sample.docx")


def deck():
    p = Presentation()
    p.slide_width, p.slide_height = In(13.333), In(7.5)
    s = p.slides.add_slide(p.slide_layouts[0])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = RGBColor(0x12, 0x24, 0x3A)
    s.shapes.title.text = "Solar for the school"
    s.placeholders[1].text = "A plan for 2027"
    for r in s.shapes.title.text_frame.paragraphs[0].runs + s.placeholders[1].text_frame.paragraphs[0].runs:
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    s = p.slides.add_slide(p.slide_layouts[1])
    s.shapes.title.text = "Why now"
    f = s.placeholders[1].text_frame
    f.text = "Bills rose 18% in a year"
    q = f.add_paragraph()
    q.text = "Most of it at midday"
    q.level = 1
    f.add_paragraph().text = "The roof is free"
    s.notes_slide.notes_text_frame.text = "Pause here."
    s = p.slides.add_slide(p.slide_layouts[5])
    s.shapes.title.text = "Costs"
    t = s.shapes.add_table(3, 2, In(0.8), In(2), In(5), In(2)).table
    for i, r in enumerate([("Part", "Lakh"), ("Panels", "6.2"), ("Inverter", "1.4")]):
        for j, x in enumerate(r):
            t.cell(i, j).text = x
    b = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, In(7), In(2), In(4), In(1.4))
    b.fill.solid()
    b.fill.fore_color.rgb = RGBColor(0xE9, 0xB4, 0x4C)
    b.text_frame.text = "Paid back in 4 years"
    b.text_frame.paragraphs[0].runs[0].font.size = Pt(24)
    s.shapes.add_picture(picture(), In(7), In(4), In(4))
    c = CategoryChartData()
    c.categories = ["Q1", "Q2"]
    c.add_series("Units", (120, 180))
    s = p.slides.add_slide(p.slide_layouts[6])
    s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, In(1), In(1), In(8), In(5), c)
    p.save(to / "sample.pptx")


def pdf():
    c = canvas.Canvas(str(to / "sample.pdf"), pagesize=A4)
    for i in range(1, 4):
        c.setFont("Helvetica-Bold", 28)
        c.drawString(72, 740, f"Rental agreement, page {i}")
        c.setFont("Helvetica", 12)
        for n in range(20):
            c.drawString(72, 700 - n * 20, f"{i}.{n + 1} The tenant and the owner agree on this invented line.")
        c.showPage()
    c.save()


if __name__ == "__main__":
    words()
    sheet()
    deck()
    if len(sys.argv) > 1:
        pdf()
        (to / "chart.png").write_bytes(picture(960, 480).getvalue())
