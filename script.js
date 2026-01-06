document.addEventListener('DOMContentLoaded', () => {
    // === STATE ===
    let transactions = JSON.parse(localStorage.getItem('transactions')) || [];
    let budgetLimit = parseFloat(localStorage.getItem('budgetLimit')) || 0;
    let userName = localStorage.getItem('userName') || 'User';
    let theme = localStorage.getItem('theme') || 'dark';

    // Migrating old data if 'type' is missing
    transactions = transactions.map(t => t.type ? t : { ...t, type: 'expense' });

    // === DOM ELEMENTS ===
    const els = {
        totalIncome: document.getElementById('total-income'),
        totalExpense: document.getElementById('total-expense'),
        netBalance: document.getElementById('net-balance'),
        txnList: document.getElementById('txn-list'),
        greeting: document.getElementById('greeting'),
        profileNameInput: document.getElementById('profile-name'),
        miniUsername: document.getElementById('mini-username'),
        catSelect: document.getElementById('txn-category'),
        budgetInput: document.getElementById('budget-limit'),
        budgetStatus: document.getElementById('budget-status'),
        toast: document.getElementById('toast'),
        themeBtn: document.getElementById('theme-toggle')
    };

    // Chart Instances
    let barChartInstance = null;
    let doughnutChartInstance = null;

    // Categories
    const CATEGORIES = ['Food', 'Transport', 'Utilities', 'Entertainment', 'Health', 'Education', 'Salary', 'Freelance', 'Other'];

    // === INIT ===
    function init() {
        applyTheme();
        els.profileNameInput.value = userName;
        els.greeting.textContent = `Welcome back, ${userName}!`;
        els.miniUsername.textContent = userName;
        els.budgetInput.value = budgetLimit || '';

        populateCategories();
        updateUI();
        setupNavigation();
    }

    // === NAVIGATION ===
    function setupNavigation() {
        const navBtns = document.querySelectorAll('.nav-btn');
        const tabs = document.querySelectorAll('.tab-content');

        navBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                // Remove active
                navBtns.forEach(b => b.classList.remove('active'));
                tabs.forEach(t => t.classList.remove('active'));

                // Add active
                btn.classList.add('active');
                const target = btn.dataset.tab;
                document.getElementById(target).classList.add('active');
            });
        });
    }

    // === CORE LOGIC ===
    function updateUI() {
        const totals = calculateTotals();
        renderSummary(totals);
        renderList();
        renderCharts();
        checkBudget(totals.expense);
    }

    function calculateTotals() {
        let income = 0;
        let expense = 0;
        transactions.forEach(t => {
            if (t.type === 'income') income += t.amount;
            else expense += t.amount;
        });
        return { income, expense, balance: income - expense };
    }

    function renderSummary({ income, expense, balance }) {
        els.totalIncome.textContent = formatCurrency(income);
        els.totalExpense.textContent = formatCurrency(expense);
        els.netBalance.textContent = formatCurrency(balance);
    }

    function renderList() {
        els.txnList.innerHTML = '';
        const filterCat = document.getElementById('filter-cat').value;

        // Sort by Date Descending
        const sorted = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

        sorted.forEach(txn => {
            if (filterCat !== 'all' && txn.category !== filterCat) return;

            const li = document.createElement('li');
            li.className = `txn-item txn-${txn.type}`;
            li.innerHTML = `
                <div>
                    <strong>${txn.description}</strong>
                    <div style="font-size:0.8rem; opacity:0.7;">${txn.date} • ${txn.category}</div>
                </div>
                <div style="text-align:right;">
                    <div style="font-weight:bold; color: ${txn.type === 'income' ? 'var(--accent-green)' : 'var(--accent-red)'}">
                        ${txn.type === 'income' ? '+' : '-'} ${formatCurrency(txn.amount)}
                    </div>
                    <button onclick="deleteTxn(${txn.id})" style="border:none; background:none; color:var(--text-main); opacity:0.5; cursor:pointer;">x</button>
                </div>
            `;
            els.txnList.appendChild(li);
        });
    }

    // === CHARTS ===
    function renderCharts() {
        // Prepare Data
        const expenses = transactions.filter(t => t.type === 'expense');

        // 1. By Category (Doughnut)
        const catMap = {};
        expenses.forEach(t => {
            catMap[t.category] = (catMap[t.category] || 0) + t.amount;
        });

        const catLabels = Object.keys(catMap);
        const catData = Object.values(catMap);

        const ctxDoughnut = document.getElementById('doughnutChart').getContext('2d');
        if (doughnutChartInstance) doughnutChartInstance.destroy();
        doughnutChartInstance = new Chart(ctxDoughnut, {
            type: 'doughnut',
            data: {
                labels: catLabels,
                datasets: [{
                    data: catData,
                    backgroundColor: ['#ef4444', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#64748b'],
                    borderWidth: 0
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
        });

        // 2. Monthly Trends (Bar)
        const monthMap = {}; // "Jan 2024": 5000
        expenses.forEach(t => {
            const d = new Date(t.date);
            const key = d.toLocaleString('default', { month: 'short', year: 'numeric' }); // "Jan 2024"
            monthMap[key] = (monthMap[key] || 0) + t.amount;
        });

        const monthLabels = Object.keys(monthMap); // e.g., ["Dec 2025", "Jan 2026"]
        const monthData = Object.values(monthMap);

        const ctxBar = document.getElementById('barChart').getContext('2d');
        if (barChartInstance) barChartInstance.destroy();
        barChartInstance = new Chart(ctxBar, {
            type: 'bar',
            data: {
                labels: monthLabels,
                datasets: [{
                    label: 'Expenses',
                    data: monthData,
                    backgroundColor: 'rgba(59, 130, 246, 0.5)',
                    borderColor: '#3b82f6',
                    borderWidth: 1
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
        });
    }

    // === ACTIONS ===
    document.getElementById('txn-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const type = document.querySelector('input[name="txn-type"]:checked').value;
        const desc = document.getElementById('txn-desc').value;
        const amount = parseFloat(document.getElementById('txn-amount').value);
        const category = document.getElementById('txn-category').value;
        const date = document.getElementById('txn-date').value;
        const isRecurring = document.getElementById('txn-recurring').checked;

        if (!desc || amount <= 0 || !date) return;

        const newTxn = {
            id: Date.now(),
            type,
            description: desc,
            amount,
            category,
            date, // string "YYYY-MM-DD"
            recurring: isRecurring
        };

        transactions.push(newTxn);
        saveData();
        updateUI();
        e.target.reset();
        document.getElementById('txn-date').valueAsDate = new Date(); // Reset date to today
        showToast('Transaction Added!');
    });

    window.deleteTxn = (id) => {
        if (confirm('Delete this transaction?')) {
            transactions = transactions.filter(t => t.id !== id);
            saveData();
            updateUI();
        }
    };

    // Tools
    document.getElementById('save-budget-btn').addEventListener('click', () => {
        budgetLimit = parseFloat(els.budgetInput.value);
        localStorage.setItem('budgetLimit', budgetLimit);
        checkBudget(calculateTotals().expense);
        showToast('Budget Saved!');
    });

    function checkBudget(totalExpense) {
        if (budgetLimit > 0) {
            const percent = (totalExpense / budgetLimit) * 100;
            els.budgetStatus.textContent = `${Math.round(percent)}% of budget used.`;
            els.budgetStatus.style.color = percent > 100 ? 'var(--accent-red)' : 'var(--text-main)';

            if (percent > 100) showToast('⚠️ Monthly Budget Exceeded!');
        } else {
            els.budgetStatus.textContent = 'No limit set.';
        }
    }

    document.getElementById('export-btn').addEventListener('click', () => {
        const header = ["ID", "Type", "Date", "Description", "Category", "Amount"];
        const rows = transactions.map(t => [t.id, t.type, t.date, t.description, t.category, t.amount]);

        let csvContent = "data:text/csv;charset=utf-8,"
            + header.join(",") + "\n"
            + rows.map(e => e.join(",")).join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "smart_wallet_data.csv");
        document.body.appendChild(link);
        link.click();
    });

    // Profile & Settings
    document.getElementById('save-profile-btn').addEventListener('click', () => {
        userName = els.profileNameInput.value;
        localStorage.setItem('userName', userName);
        els.greeting.textContent = `Welcome back, ${userName}!`;
        els.miniUsername.textContent = userName;
        showToast('Profile Updated!');
    });

    els.themeBtn.addEventListener('click', () => {
        theme = theme === 'dark' ? 'light' : 'dark';
        applyTheme();
    });

    document.getElementById('reset-all-btn').addEventListener('click', () => {
        if (confirm('DANGER: This will wipe all data. Continue?')) {
            localStorage.clear();
            location.reload();
        }
    });

    // Helpers
    function saveData() {
        localStorage.setItem('transactions', JSON.stringify(transactions));
    }

    function populateCategories() {
        const select = document.getElementById('txn-category');
        const filter = document.getElementById('filter-cat');

        CATEGORIES.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            select.appendChild(opt);

            const opt2 = document.createElement('option');
            opt2.value = c;
            opt2.textContent = c;
            filter.appendChild(opt2);
        });
    }

    function formatCurrency(num) {
        return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(num);
    }

    function applyTheme() {
        if (theme === 'light') {
            document.body.classList.add('light-mode');
            els.themeBtn.textContent = '🌞 Light Mode';
        } else {
            document.body.classList.remove('light-mode');
            els.themeBtn.textContent = '🌙 Dark Mode';
        }
        localStorage.setItem('theme', theme);
    }

    function showToast(msg) {
        els.toast.textContent = msg;
        els.toast.classList.remove('hidden');
        setTimeout(() => els.toast.classList.add('hidden'), 3000);
    }

    // Currency Converter (Mock)
    document.getElementById('convert-btn').addEventListener('click', () => {
        const amt = parseFloat(document.getElementById('conv-amount').value);
        const from = document.getElementById('conv-from').value;
        const to = document.getElementById('conv-to').value;

        if (!amt) return;

        // Mock Rate (1 USD = 83 INR)
        let rate = 83;
        let res = 0;

        if (from === 'USD' && to === 'INR') res = amt * rate;
        else if (from === 'INR' && to === 'USD') res = amt / rate;
        else res = amt;

        document.getElementById('conv-result').textContent = `Result: ${res.toFixed(2)} ${to}`;
    });

    // Default Date
    document.getElementById('txn-date').valueAsDate = new Date();

    init();
});
