// Elementlar
const form = document.getElementById("entryForm");
const tableBody = document.querySelector("#dataTable tbody");
const searchInput = document.getElementById("search");
const addSection = document.getElementById("addSection");
const listSection = document.getElementById("listSection");
const addTab = document.getElementById("addTab");
const listTab = document.getElementById("listTab");

let debts = JSON.parse(localStorage.getItem("debts")) || [];

// — Formatlash yordamchi
function formatDate(d) {
  if (!d) return "-";
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString();
}

// Jadvalni chizish
function renderTable(data = debts) {
  tableBody.innerHTML = "";
  data.forEach((item, i) => {
    const tr = document.createElement("tr");
    const statusPill = item.paid
      ? `<span class="pill paid">To'langan</span>`
      : `<span class="pill open">To'lanmagan</span>`;
    tr.innerHTML = `
      <td>${i + 1}</td>
      <td>${item.firstName}</td>
      <td>${item.lastName}</td>
      <td>${item.phone || "-"}</td>
      <td>${item.amount} so‘m</td>
      <td>${formatDate(item.date)}</td>
      <td>${formatDate(item.repaymentDate)}</td>
      <td>${statusPill}</td>
      <td>${item.note || "-"}</td>
      <td>
        ${
          !item.paid
            ? `<button class="action-btn pay-btn" onclick="markPaid(${i})">✔ To'landi</button>`
            : ""
        }
        <button class="action-btn sms-btn" onclick="sendSmsNow(${i})">✉️ SMS</button>
        <button class="action-btn del-btn" onclick="deleteDebt(${i})">🗑️</button>
      </td>
    `;
    tableBody.appendChild(tr);
  });
}

// Saqlash va localStorage
function saveAll() {
  localStorage.setItem("debts", JSON.stringify(debts));
}

// Qo'shish
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const newDebt = {
    firstName: document.getElementById("firstName").value.trim(),
    lastName: document.getElementById("lastName").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    amount: document.getElementById("amount").value.trim(),
    date: document.getElementById("date").value,
    repaymentDate: document.getElementById("repaymentDate").value,
    note: document.getElementById("note").value.trim(),
    sendSms: document.getElementById("sendSms").value === "yes",
    paid: false,
    notified: false, // bizga kerak: bir martalik ogohlantirish to'g'ri yuborilganligini esdan chiqarish uchun
  };

  debts.push(newDebt);
  saveAll();
  form.reset();
  renderTable();
  alert("✅ Qarz saqlandi!");
});

// O'chirish
function deleteDebt(index) {
  if (confirm("Haqiqatan ham o‘chirmoqchimisiz?")) {
    debts.splice(index, 1);
    saveAll();
    renderTable();
  }
}

// Mark paid
function markPaid(index) {
  debts[index].paid = true;
  saveAll();
  renderTable();
}

// Qo'lda hozir SMS yuborish (frontendi backendga chaqiradi)
async function sendSmsNow(index) {
  const item = debts[index];
  if (!item.phone) {
    alert("Telefon raqam kiritilmagan.");
    return;
  }
  const message = `Salom ${item.firstName}. Sizdan ${item.amount} so'm qarz qaytarilishi kutilmoqda. Iltimos bog'laning.`;
  // Frontenddan backendga POST qilish (agar backend bo'lsa)
  try {
    const res = await fetch("/api/send-sms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: item.phone, message }),
    });
    if (res.ok) {
      alert("SMS yuborildi (serverga so‘rov yo‘naltirildi).");
    } else {
      // backend yo'q bo'lsa yoki xato bo'lsa:
      alert(
        "Xatolik: SMS yuborilmadi. Agar server yo'q bo'lsa, serverni ishga tushiring yoki keyingi variantlarni ko'ring."
      );
    }
  } catch (err) {
    console.error(err);
    alert("Xatolik: SMS yuborish uchun serverga ulanib bo'lmadi.");
  }
}

// Qidiruv
searchInput.addEventListener("input", (e) => {
  const value = e.target.value.toLowerCase();
  const filtered = debts.filter(
    (d) =>
      d.firstName.toLowerCase().includes(value) ||
      d.lastName.toLowerCase().includes(value) ||
      (d.phone || "").toLowerCase().includes(value)
  );
  renderTable(filtered);
});

// Bo'limlar orasida almashish
addTab.addEventListener("click", () => {
  addTab.classList.add("active");
  listTab.classList.remove("active");
  addSection.classList.remove("hidden");
  listSection.classList.add("hidden");
});
listTab.addEventListener("click", () => {
  listTab.classList.add("active");
  addTab.classList.remove("active");
  listSection.classList.remove("hidden");
  addSection.classList.add("hidden");
  renderTable();
});

// === AVTOMATIK TEKSHIRUV (brauzer ochiq bo'lsa) ===
// Har 60 soniyada tekshiradi — agar bugun repaymentDate bo'lsa va sendSms==true va hali notified=false va paid==false -> backendga /api/send-sms chaqiradi
async function checkDueAndNotify() {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10); // "YYYY-MM-DD"
  let changed = false;

  for (let i = 0; i < debts.length; i++) {
    const d = debts[i];
    if (!d.paid && d.sendSms && !d.notified && d.repaymentDate) {
      // taqqoslash: repaymentDate == today
      if (d.repaymentDate === todayStr) {
        // browser Notification (mahalliy)
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("Qarz qaytarish kuni!", {
            body: `${d.firstName} ${d.lastName} — ${d.amount} so'm qaytarishi kerak.`,
          });
        } else if (
          "Notification" in window &&
          Notification.permission !== "denied"
        ) {
          Notification.requestPermission().then((perm) => {
            if (perm === "granted") {
              new Notification("Qarz qaytarish kuni!", {
                body: `${d.firstName} ${d.lastName} — ${d.amount} so'm qaytarishi kerak.`,
              });
            }
          });
        }

        // Backendga SMS so'rovi
        try {
          await fetch("/api/send-sms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone: d.phone,
              message: `Salom ${d.firstName}. Bugun ${d.amount} so‘m qarzingizni qaytarishingiz kerak. Iltimos bog'laning.`,
            }),
          });
        } catch (err) {
          console.warn("SMS uchun server bilan ulanishda xatolik:", err);
        }

        d.notified = true;
        changed = true;
      }
    }
  }

  if (changed) {
    saveAll();
    renderTable();
  }
}

// boshlang'ich ishga tushirish
renderTable();
// tez-tez tekshirish (60 soniya)
setInterval(checkDueAndNotify, 60 * 1000);
// ilk tekshiruv ochilganda darhol ishga tushsin
checkDueAndNotify();
