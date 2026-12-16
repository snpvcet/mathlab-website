
// ============================================
// MATHLAB - MAIN APPLICATION JAVASCRIPT
// STUDENT + ADMIN DASHBOARD
// ============================================


// ============================================
// 1. SUPABASE CONFIGURATION
// ============================================

const SUPABASE_URL = "https://qcdupdeduabzwnpukhaj.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_TUj7Rsxjywqlg1MFiBYfpA_RuTH_aq0";

const configured =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_") &&
  !SUPABASE_ANON_KEY.includes("YOUR_");

const supabaseClient = configured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const $ = id => document.getElementById(id);


// ============================================
// 2. INITIAL PAGE SETTINGS
// ============================================

$("year").textContent = new Date().getFullYear();

$("menuToggle").addEventListener("click", () => {
  $("nav").classList.toggle("open");
});


// ============================================
// 3. LOGIN / REGISTER TAB SWITCHING
// ============================================

document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => {

    document.querySelectorAll(".tab").forEach(x => {
      x.classList.toggle("active", x === btn);
    });

    $("loginForm").classList.toggle(
      "hidden",
      btn.dataset.tab !== "login"
    );

    $("registerForm").classList.toggle(
      "hidden",
      btn.dataset.tab !== "register"
    );

    $("authMessage").textContent = "";
  });
});


// ============================================
// 4. MESSAGE AND CONFIGURATION FUNCTIONS
// ============================================

function message(text, error = false) {
  $("authMessage").textContent = text;
  $("authMessage").style.color =
    error ? "#b42318" : "#0879b5";
}

function requireConfig() {

  if (!supabaseClient) {
    message(
      "Supabase configuration is unavailable.",
      true
    );
    return false;
  }

  return true;
}


// ============================================
// 5. SAFE HTML ELEMENT HELPERS
// ============================================

function createElement(tag, text = "", className = "") {

  const element = document.createElement(tag);

  element.textContent = text;

  if (className) {
    element.className = className;
  }

  return element;
}

function formatDate(value) {

  if (!value) return "Not available";

  return new Date(value).toLocaleDateString("en-IN");
}


// ============================================
// 6. STUDENT REGISTRATION
// ============================================

$("registerForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!requireConfig()) return;

  message("Creating your account...");

  const name = $("regName").value.trim();
  const email = $("regEmail").value.trim();
  const password = $("regPassword").value;

  const { data, error } =
    await supabaseClient.auth.signUp({

      email,
      password,

      options: {
        data: {
          full_name: name,
          phone: $("regPhone").value.trim(),
          degree: $("regDegree").value,
          university: $("regUniversity").value.trim(),
          interest: $("regInterest").value
        }
      }

    });

  if (error) {
    message(error.message, true);
    return;
  }

  message(
    data.session
      ? "Account created. Opening your dashboard..."
      : "Account created. Check your email to confirm your address, then log in."
  );

  if (data.session) {
    await routeDashboard(data.session.user);
  }

});


// ============================================
// 7. STUDENT / ADMIN LOGIN
// ============================================

$("loginForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!requireConfig()) return;

  message("Signing in...");

  const { data, error } =
    await supabaseClient.auth.signInWithPassword({

      email: $("loginEmail").value.trim(),
      password: $("loginPassword").value

    });

  if (error) {
    message(error.message, true);
    return;
  }

  message("");

  await routeDashboard(data.user);

});


// ============================================
// 8. SECURE DASHBOARD ROUTING
// ============================================

async function routeDashboard(user) {

  $("dashboard").classList.add("hidden");
  $("adminDashboard").classList.add("hidden");

  message("Verifying account permissions...");
// Hide public homepage after successful login
document.body.classList.add("mathlab-authenticated");
  const { data: isAdmin, error } =
    await supabaseClient.rpc("is_mathlab_admin");

  if (error) {

    message(
      "Unable to verify account permissions. Please refresh and try again.",
      true
    );

    return;
  }

  message("");

  if (isAdmin === true) {

    await showAdminDashboard(user);

  } else {

    await showDashboard(user);

  }

}


// ============================================
// 9. STUDENT DASHBOARD
// ============================================

async function showDashboard(user) {

  $("adminDashboard").classList.add("hidden");
  $("dashboard").classList.remove("hidden");

  const metadata = user.user_metadata || {};

  const fullName = metadata.full_name || "Student";
  const email = user.email || "Not available";
  const phone = metadata.phone || "Not provided";
  const degree = metadata.degree || "Not specified";
  const university = metadata.university || "Not provided";
  const interest = metadata.interest || "Not specified";

  // Fill profile editing form

  $("editName").value = metadata.full_name || "";
  $("editPhone").value = metadata.phone || "";
  $("editDegree").value =
    metadata.degree || "M.Sc. Mathematics";
  $("editUniversity").value = metadata.university || "";
  $("editInterest").value =
    metadata.interest || "Numerical Analysis";

  const registrationDate = formatDate(user.created_at);

  $("studentName").textContent = fullName;
  $("studentEmail").textContent = email;

  $("profileDetails").style.whiteSpace = "pre-line";

  $("profileDetails").textContent = [
    `Full Name: ${fullName}`,
    `Email: ${email}`,
    `Mobile Number: ${phone}`,
    `Degree: ${degree}`,
    `University / College: ${university}`,
    `Research Interest: ${interest}`,
    `Registration Date: ${registrationDate}`
  ].join("\n");

  $("projectDetails").textContent =
    "Loading your project enquiries...";

  $("projectDetails").style.whiteSpace = "pre-line";

  $("paymentDetails").textContent =
    "No payment record is displayed yet.";


  // Fetch student's projects

  const {
    data: projects,
    error: projectError
  } = await supabaseClient
    .from("student_projects")
    .select(`
      id,
      project_title,
      status,
      updated_at,
      degree,
      research_area,
      programming_language,
      description
    `)
    .eq("student_id", user.id)
    .order("updated_at", { ascending: false });


  if (projectError) {

    $("projectDetails").textContent =
      "Unable to load project enquiries: " +
      projectError.message;

  } else if (!projects || projects.length === 0) {

    $("projectDetails").textContent =
      "No project enquiries submitted yet.";

  } else {

    $("projectDetails").textContent =
      projects.map((project, index) => {

        return [
          `PROJECT ${index + 1}: ${project.project_title}`,
          `Status: ${project.status || "Enquiry received"}`,
          `Degree: ${project.degree || "Not specified"}`,
          `Research Area: ${project.research_area || "Not specified"}`,
          `Programming: ${project.programming_language || "Not specified"}`,
          `Description: ${project.description || "Not specified"}`,
          `Last Updated: ${formatDate(project.updated_at)}`
        ].join("\n");

      }).join("\n\n--------------------\n\n");

  }


  // Fetch student's payment history

  const {
    data: payments,
    error: paymentError
  } = await supabaseClient
    .from("payments")
    .select("amount,currency,status,created_at")
    .eq("student_id", user.id)
    .order("created_at", { ascending: false })
    .limit(3);

  if (paymentError) {

    $("paymentDetails").textContent =
      "Unable to load payment history.";

  } else if (payments?.length) {

    $("paymentDetails").textContent =
      payments.map(p =>
        `${p.currency} ${(p.amount / 100).toFixed(2)} — ${p.status}`
      ).join(" | ");

  }

  await loadStudentLearning(user);

  $("dashboard").scrollIntoView({
    behavior: "smooth"
  });

}


// ============================================
// 10. ADMIN DASHBOARD
// ============================================

async function showAdminDashboard(user) {

  $("dashboard").classList.add("hidden");
  $("adminDashboard").classList.remove("hidden");

  $("adminEnquiryMessage").textContent =
    "Loading administration data...";

  $("adminEnquiryList").replaceChildren();
  $("adminPaymentList").replaceChildren();


  // --------------------------------------------
  // A. FETCH REGISTERED STUDENTS
  // --------------------------------------------

  const {
    data: students,
    error: studentError
  } = await supabaseClient.rpc(
    "mathlab_admin_list_students"
  );

  if (studentError) {

    $("adminEnquiryMessage").textContent =
      "Unable to load student information: " +
      studentError.message;

    return;
  }

  const studentList = students || [];

  // Exclude the currently logged-in admin account
  // from the student count.

  const actualStudents = studentList.filter(
    student => student.user_id !== user.id
  );

  $("adminTotalStudents").textContent =
    actualStudents.length;


  // Create student lookup map

  const studentMap = new Map();

  studentList.forEach(student => {

    studentMap.set(student.user_id, student);

  });


  // --------------------------------------------
  // B. FETCH ALL PROJECT ENQUIRIES
  // --------------------------------------------

  const {
    data: projects,
    error: projectError
  } = await supabaseClient
    .from("student_projects")
    .select(`
      id,
      student_id,
      project_title,
      status,
      updated_at,
      degree,
      research_area,
      programming_language,
      description
    `)
    .order("updated_at", { ascending: false });


  if (projectError) {

    $("adminEnquiryMessage").textContent =
      "Unable to load project enquiries: " +
      projectError.message;

    return;
  }

  const projectList = projects || [];

  $("adminTotalEnquiries").textContent =
    projectList.length;

  const pendingCount = projectList.filter(project => {

    const status = (project.status || "").toLowerCase();

    return [
      "enquiry received",
      "under review",
      "in progress",
      "on hold"
    ].includes(status);

  }).length;

  $("adminPendingEnquiries").textContent =
    pendingCount;


  // --------------------------------------------
  // C. DISPLAY PROJECT ENQUIRIES
  // --------------------------------------------

  if (projectList.length === 0) {

    $("adminEnquiryList").textContent =
      "No student enquiries received yet.";

  } else {

    projectList.forEach((project, index) => {

      const student =
        studentMap.get(project.student_id) || {};

      const profile = student.profile || {};

      const card = createElement("article", "", "dash-card");

      card.style.marginBottom = "18px";

      const heading = createElement(
        "h3",
        `PROJECT ${index + 1}: ${project.project_title}`
      );

      card.appendChild(heading);

      const details = [

        `Student: ${profile.full_name || "Not available"}`,
        `Email: ${student.email || "Not available"}`,
        `Mobile: ${profile.phone || "Not provided"}`,
        `Degree: ${project.degree || profile.degree || "Not specified"}`,
        `University: ${profile.university || "Not provided"}`,
        `Research Interest: ${profile.interest || "Not specified"}`,
        `Research Area: ${project.research_area || "Not specified"}`,
        `Programming: ${project.programming_language || "Not specified"}`,
        `Description: ${project.description || "Not provided"}`,
        `Last Updated: ${formatDate(project.updated_at)}`

      ];

      details.forEach(detail => {

        card.appendChild(createElement("p", detail));

      });


      // Status selection

      card.appendChild(
        createElement("h4", "Update Project Status")
      );

      const statusLabel = createElement(
        "label",
        "Select status"
      );

      const statusSelect = document.createElement("select");

      const statuses = [
        "Enquiry received",
        "Under Review",
        "In Progress",
        "On Hold",
        "Completed",
        "Rejected"
      ];

      const currentStatus =
        project.status || "Enquiry received";

      if (!statuses.includes(currentStatus)) {
        statuses.unshift(currentStatus);
      }

      statuses.forEach(status => {

        const option = document.createElement("option");

        option.value = status;
        option.textContent = status;

        if (status === currentStatus) {
          option.selected = true;
        }

        statusSelect.appendChild(option);

      });

      statusLabel.appendChild(statusSelect);
      card.appendChild(statusLabel);


      // Save status button

      const updateButton = createElement(
        "button",
        "Update Status",
        "btn btn-primary"
      );

      updateButton.type = "button";

      const updateMessage = createElement("p", "");

      updateButton.addEventListener("click", async () => {

        updateButton.disabled = true;
        updateButton.textContent = "Updating...";

        const newStatus = statusSelect.value;

        const { error } = await supabaseClient
          .from("student_projects")
          .update({
            status: newStatus,
            updated_at: new Date().toISOString()
          })
          .eq("id", project.id);

        if (error) {

          updateMessage.textContent =
            "Update failed: " + error.message;

        } else {

          updateMessage.textContent =
            "Project status updated successfully.";

          updateMessage.style.color = "green";

        }

        updateButton.disabled = false;
        updateButton.textContent = "Update Status";

      });

      card.appendChild(updateButton);
      card.appendChild(updateMessage);

      $("adminEnquiryList").appendChild(card);

    });

  }


  // --------------------------------------------
  // D. FETCH ALL PAYMENT RECORDS
  // --------------------------------------------

  const {
    data: payments,
    error: paymentError
  } = await supabaseClient
    .from("payments")
    .select(`
      student_id,
      amount,
      currency,
      service,
      status,
      created_at,
      razorpay_order_id,
      razorpay_payment_id
    `)
    .order("created_at", { ascending: false });


  if (paymentError) {

    $("adminPaymentList").textContent =
      "Unable to load payment records: " +
      paymentError.message;

  } else if (!payments || payments.length === 0) {

    $("adminPaymentList").textContent =
      "No payment records available.";

  } else {

    payments.forEach((payment, index) => {

      const student =
        studentMap.get(payment.student_id) || {};

      const profile = student.profile || {};

      const card = createElement(
        "article",
        "",
        "dash-card"
      );

      card.style.marginBottom = "15px";

      const heading = createElement(
        "h3",
        `PAYMENT ${index + 1}`
      );

      card.appendChild(heading);

      const amount =
        Number(payment.amount || 0) / 100;

      const details = [

        `Student: ${profile.full_name || "Not available"}`,
        `Email: ${student.email || "Not available"}`,
        `Service: ${payment.service || "Not specified"}`,
        `Amount: ${payment.currency || "INR"} ${amount.toFixed(2)}`,
        `Status: ${payment.status || "Not available"}`,
        `Payment Date: ${formatDate(payment.created_at)}`,
        `Order ID: ${payment.razorpay_order_id || "Not available"}`,
        `Payment ID: ${payment.razorpay_payment_id || "Not available"}`

      ];

      details.forEach(detail => {

        card.appendChild(createElement("p", detail));

      });

      $("adminPaymentList").appendChild(card);

    });

  }


  $("adminEnquiryMessage").textContent =
    "Administration data loaded successfully.";

  await loadAdminPortal(user);

  $("adminDashboard").scrollIntoView({
    behavior: "smooth"
  });

}


// ============================================
// 11. STUDENT LOGOUT
// ============================================

$("logoutBtn").addEventListener("click", async () => {

  if (supabaseClient) {
    await supabaseClient.auth.signOut();
  }

  $("dashboard").classList.add("hidden");
  $("adminDashboard").classList.add("hidden");
document.body.classList.remove("mathlab-authenticated");
window.scrollTo({ top: 0, behavior: "smooth" });
  message("You have been logged out.");

});


// ============================================
// 12. ADMIN LOGOUT
// ============================================

$("adminLogoutBtn").addEventListener("click", async () => {

  if (supabaseClient) {
    await supabaseClient.auth.signOut();
  }

  $("adminDashboard").classList.add("hidden");
  $("dashboard").classList.add("hidden");
document.body.classList.remove("mathlab-authenticated");
window.scrollTo({ top: 0, behavior: "smooth" });
  message("Admin logged out successfully.");

});


// ============================================
// 13. RESTORE EXISTING LOGIN SESSION
// ============================================

if (supabaseClient) {

  supabaseClient.auth.getSession().then(({ data, error }) => {

    if (error) {
      message("Unable to restore login session.", true);
      return;
    }

    if (data.session) {
      routeDashboard(data.session.user);
    }

  });

}


// ============================================
// 14. STUDENT PROJECT ENQUIRY SUBMISSION
// ============================================

$("projectEnquiryForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!supabaseClient) {

    $("enquiryMessage").textContent =
      "Database connection is unavailable.";

    return;
  }

  const {
    data: { session },
    error: sessionError
  } = await supabaseClient.auth.getSession();

  if (sessionError || !session) {

    $("enquiryMessage").textContent =
      "Please log in first.";

    return;
  }

  const enquiry = {

    student_id: session.user.id,

    project_title:
      $("enquiryTitle").value.trim(),

    degree:
      $("enquiryDegree").value,

    research_area:
      $("enquiryArea").value,

    programming_language:
      $("enquiryLanguage").value,

    description:
      $("enquiryDescription").value.trim(),

    status: "Enquiry received"

  };

  $("enquiryMessage").textContent =
    "Submitting your enquiry...";

  const { error } = await supabaseClient
    .from("student_projects")
    .insert(enquiry);

  if (error) {

    $("enquiryMessage").textContent =
      "Submission failed: " + error.message;

    return;
  }

  $("enquiryMessage").textContent =
    "Your project enquiry was submitted successfully!";

  $("projectEnquiryForm").reset();

  await showDashboard(session.user);

});


// ============================================
// 15. STUDENT PROFILE UPDATE
// ============================================

$("profileForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!supabaseClient) {

    $("profileMessage").textContent =
      "Database connection is unavailable.";

    return;
  }

  $("profileMessage").textContent =
    "Saving your profile...";

  const updatedDetails = {

    full_name: $("editName").value.trim(),
    phone: $("editPhone").value.trim(),
    degree: $("editDegree").value,
    university: $("editUniversity").value.trim(),
    interest: $("editInterest").value

  };

  const { data, error } =
    await supabaseClient.auth.updateUser({
      data: updatedDetails
    });

  if (error) {

    $("profileMessage").textContent =
      "Profile update failed: " + error.message;

    return;
  }

  await showDashboard(data.user);

  $("profileMessage").textContent =
    "Your profile was updated successfully!";

});


// ============================================
// 16. RAZORPAY PAYMENT
// ============================================

$("payBtn").addEventListener("click", async () => {

  if (!supabaseClient) {

    message(
      "Connect Supabase first to enable secure payments.",
      true
    );

    return;
  }

  const {
    data: { session }
  } = await supabaseClient.auth.getSession();

  if (!session) {

    message(
      "Please log in before making a payment.",
      true
    );

    return;
  }

  const service = $("serviceSelect").value;

  const response = await fetch("/api/create-order", {

    method: "POST",

    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${session.access_token}`
    },

    body: JSON.stringify({ service })

  });

  const order = await response.json();

  if (!response.ok) {

    alert(
      order.error || "Could not create payment order."
    );

    return;
  }

  const checkout = new Razorpay({

    key: order.keyId,

    amount: order.amount,

    currency: order.currency,

    name: "MATHLAB",

    description: order.description,

    order_id: order.orderId,

    handler: async result => {

      const verify = await fetch("/api/verify-payment", {

        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`
        },

        body: JSON.stringify({
          ...result,
          service
        })

      });

      const verified = await verify.json();

      alert(
        verify.ok
          ? "Payment verified successfully."
          : "Payment received but verification is pending: " +
            (verified.error || "Contact support.")
      );

      if (verify.ok) {
        await showDashboard(session.user);
      }

    },

    prefill: {
      email: session.user.email
    },

    theme: {
      color: "#102b4e"
    }

  });

  checkout.open();

});




// ============================================================
// STAGE 12: COMPLETE ADMIN MANAGEMENT PORTAL
// ============================================================

let adminCache = {
  students: [], enquiries: [], courses: [], catalogue: [],
  enrolments: [], resources: [], payments: []
};

function safeText(value) {
  return value === null || value === undefined || value === ""
    ? "—" : String(value);
}

function adminCard(title, lines) {
  const card = createElement("article", "", "dash-card");
  card.style.marginBottom = "14px";
  card.appendChild(createElement("h3", title));
  lines.forEach(line => card.appendChild(createElement("p", line)));
  return card;
}

// ============================================
// ADMIN EXPANDABLE RECORD COMPONENT
// ============================================

function createAdminAccordion(title, subtitle = "") {

    const details = document.createElement("details");
    details.className = "admin-accordion";

    const summary = document.createElement("summary");
    summary.className = "admin-accordion-heading";

    const headingGroup = document.createElement("span");
    headingGroup.className = "admin-accordion-heading-group";

    const heading = createElement(
        "span",
        title,
        "admin-accordion-title"
    );

    const description = createElement(
        "small",
        subtitle,
        "admin-accordion-description"
    );

    const arrow = createElement(
        "span",
        "+",
        "admin-accordion-arrow"
    );

    headingGroup.append(heading, description);
    summary.append(headingGroup, arrow);

    const body = document.createElement("div");
    body.className = "admin-accordion-body";

    details.append(summary, body);

    details.addEventListener("toggle", () => {
        arrow.textContent = details.open ? "−" : "+";
    });

    return {
        details,
        body
    };
}

function csvDownload(filename, rows) {
  if (!rows || !rows.length) {
    $("adminExportMessage").textContent = "There are no records to export.";
    return;
  }
  const headers = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const quote = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = "\uFEFF" + [
    headers.map(quote).join(","),
    ...rows.map(row => headers.map(h => quote(row[h])).join(","))
  ].join("\r\n");
  const blob = new Blob([csv], {type: "text/csv;charset=utf-8;"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
  $("adminExportMessage").textContent = `${filename} downloaded.`;
}


function renderAdminRecentActivity(studentById, courseById, user) {
  const dashboard = $("adminDashboard");
  if (!dashboard) return;

  let section = $("adminRecentActivity");

  if (!section) {
    section = document.createElement("section");
    section.id = "adminRecentActivity";
    section.className = "dash-card";
    section.style.marginTop = "24px";
    dashboard.appendChild(section);
  }

  section.replaceChildren();

  section.appendChild(createElement("h3", "Recent Activity"));
  section.appendChild(createElement(
    "p",
    "Latest registrations, enquiries, enrolments and payments."
  ));

  // Search field
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search student, email or project...";
  search.setAttribute("aria-label", "Search recent activity");
  search.style.width = "100%";
  search.style.margin = "10px 0";

  // Activity category filter
  const filter = document.createElement("select");
  filter.setAttribute("aria-label", "Filter activity category");
  filter.style.width = "100%";
  filter.style.marginBottom = "10px";

  [
    ["all", "All Activities"],
    ["Student Registration", "Registrations"],
    ["Project Enquiry", "Project Enquiries"],
    ["Course Enrolment", "Course Enrolments"],
    ["Payment Activity", "Payments"]
  ].forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    filter.appendChild(option);
  });

  // Refresh button
  const refresh = createElement("button", "Refresh Activity", "btn btn-primary");
  refresh.type = "button";
  refresh.style.marginBottom = "15px";

  const results = document.createElement("div");
  results.id = "adminRecentActivityResults";

  section.append(search, filter, refresh, results);

  const activities = [];

  adminCache.students.forEach(s => {
    const profile = s.profile || {};
    activities.push({
      type: "Student Registration",
      detail: `${profile.full_name || "Student"} · ${s.email || ""}`,
      date: s.created_at
    });
  });

  adminCache.enquiries.forEach(p => {
    const student = studentById.get(p.student_id) || {};
    const profile = student.profile || {};

    activities.push({
      type: "Project Enquiry",
      detail: `${p.project_title} · ${profile.full_name || student.email || "Student"} · Status: ${p.status || "Unknown"}`,
      date: p.updated_at
    });
  });

  adminCache.enrolments.forEach(e => {
    const student = studentById.get(e.student_id) || {};
    const profile = student.profile || {};
    const course = courseById.get(e.course_id) || {};

    activities.push({
      type: "Course Enrolment",
      detail: `${profile.full_name || student.email || "Student"} · ${course.title || "Course"} · ${e.status || "Unknown"}`,
      date: e.enrolled_at
    });
  });

  adminCache.payments.forEach(p => {
    const student = studentById.get(p.student_id) || {};
    const profile = student.profile || {};

    activities.push({
      type: "Payment Activity",
      detail: `${profile.full_name || student.email || "Student"} · ₹${(Number(p.amount || 0) / 100).toFixed(2)} · ${p.status || "Unknown"}`,
      date: p.created_at
    });
  });

  activities.sort((a, b) =>
    new Date(b.date || 0) - new Date(a.date || 0)
  );

  function displayActivities() {
    results.replaceChildren();

    const query = search.value.trim().toLowerCase();
    const category = filter.value;

    const filtered = activities.filter(activity => {
      const matchesCategory =
        category === "all" || activity.type === category;

      const matchesSearch =
        `${activity.type} ${activity.detail}`.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });

    const latest = filtered.slice(0, 12);

    if (!latest.length) {
      results.appendChild(createElement("p", "No matching activities found."));
      return;
    }

    latest.forEach(activity => {
      const item = document.createElement("article");
      item.className = "admin-activity-item";

      item.append(
        createElement("strong", activity.type),
        createElement("p", activity.detail),
        createElement(
          "small",
          activity.date ? formatDate(activity.date) : "Date unavailable"
        )
      );

      results.appendChild(item);
    });

    const count = createElement(
      "small",
      `Showing ${latest.length} of ${filtered.length} matching activities.`
    );

    results.appendChild(count);
  }

  search.addEventListener("input", displayActivities);
  filter.addEventListener("change", displayActivities);

  refresh.addEventListener("click", async () => {
    refresh.disabled = true;
    refresh.textContent = "Refreshing...";

    try {
      await loadAdminPortal(user);
    } finally {
      refresh.disabled = false;
      refresh.textContent = "Refresh Activity";
    }
  });

  displayActivities();
}


async function loadAdminPortal(user) {
  const msg = $("adminPortalMessage");
  if (msg) msg.textContent = "Loading management portal...";

  const [studentsR, enquiriesR, coursesR, catalogueR, enrolmentsR, resourcesR, paymentsR] =
    await Promise.all([
      supabaseClient.rpc("mathlab_admin_list_students"),
      supabaseClient.from("student_projects").select("*").order("updated_at",{ascending:false}),
      supabaseClient.from("courses").select("*").order("created_at",{ascending:false}),
      supabaseClient.from("available_projects").select("*").order("created_at",{ascending:false}),
      supabaseClient.from("course_enrolments").select("*").order("enrolled_at",{ascending:false}),
      supabaseClient.from("course_resources").select("*").order("display_order"),
      supabaseClient.from("payments").select("*").order("created_at",{ascending:false})
    ]);

  const failed = [studentsR,enquiriesR,coursesR,catalogueR,enrolmentsR,resourcesR,paymentsR].find(r=>r.error);
  if (failed) {
    if (msg) msg.textContent = "Some admin data could not be loaded: " + failed.error.message;
    return;
  }
  adminCache = {
    students: (studentsR.data||[]).filter(s=>s.user_id !== user.id),
    enquiries: enquiriesR.data||[], courses:coursesR.data||[],
    catalogue:catalogueR.data||[], enrolments:enrolmentsR.data||[],
    resources:resourcesR.data||[], payments:paymentsR.data||[]
  };

  const studentById = new Map((studentsR.data||[]).map(s=>[s.user_id,s]));
  const courseById = new Map(adminCache.courses.map(c=>[c.id,c]));
  const revenue = adminCache.payments.filter(p=>(p.status||"").toLowerCase()==="success")
    .reduce((sum,p)=>sum + Number(p.amount||0),0)/100;
  $("adminCourseCount").textContent = adminCache.courses.filter(c=>c.is_published).length;
  $("adminProjectCount").textContent = adminCache.catalogue.filter(p=>p.is_active).length;
  $("adminRevenue").textContent = `₹${revenue.toFixed(2)}`;
  $("adminRevenueDetail").textContent = `₹${revenue.toFixed(2)}`;
  $("adminSuccessfulPayments").textContent = adminCache.payments.filter(p=>(p.status||"").toLowerCase()==="success").length;
  $("adminPendingPayments").textContent = adminCache.payments.filter(p=>["created","pending","authorized"].includes((p.status||"").toLowerCase())).length;

  renderAdminStudents(studentById);
  renderAdminEnquiries(studentById);
  renderAdminCourses();
  renderAdminCatalogue();
  renderAdminEnrolments(studentById,courseById);
  renderAdminResources(courseById,studentById);
  renderAdminPayments(studentById);

renderAdminRecentActivity(studentById, courseById, user);
  populateResourceCourses();
  populateResearchAreas();
  if (msg) msg.textContent = "All management modules loaded.";
}


function renderAdminStudents() {

    const host = $("adminStudentList");
    host.replaceChildren();

    const q = ($("adminStudentSearch").value || "").toLowerCase();

    const rows = adminCache.students.filter(s => {

        const p = s.profile || {};

        return `${p.full_name || ""} ${s.email || ""}`
            .toLowerCase()
            .includes(q);

    });

    if (!rows.length) {
        host.textContent = "No matching students.";
        return;
    }

    rows.forEach(s => {

        const p = s.profile || {};

        const name = p.full_name || "Student";
        const email = s.email || "Email unavailable";

        const accordion = createAdminAccordion(
            name,
            email + " · " + (p.degree || "Degree not specified")
        );

        const details = [

            `Email: ${safeText(s.email)}`,
            `Mobile: ${safeText(p.phone)}`,
            `Degree: ${safeText(p.degree)}`,
            `College: ${safeText(p.university)}`,
            `Research interest: ${safeText(p.interest)}`,
            `Registered: ${formatDate(s.created_at)}`,
            `Student ID: ${s.user_id}`

        ];

        details.forEach(line => {
            accordion.body.appendChild(
                createElement("p", line)
            );
        });

        host.appendChild(accordion.details);

    });

}



function renderAdminEnquiries(studentMap) {

    const host = $("adminEnquiryList");
    host.replaceChildren();

    const statusFilter = $("adminStatusFilter").value;
    const areaFilter = $("adminAreaFilter").value;

    const filtered = adminCache.enquiries.filter(p =>
        (!statusFilter || p.status === statusFilter) &&
        (!areaFilter || p.research_area === areaFilter)
    );

    if (!filtered.length) {
        host.textContent =
            "No enquiries match the selected filters.";
        return;
    }

    filtered.forEach((p, i) => {

        const student = studentMap.get(p.student_id) || {};
        const profile = student.profile || {};

        const studentName =
            profile.full_name || "Student";

        const studentEmail =
            student.email || "Email unavailable";

        const accordion = createAdminAccordion(
            `Enquiry ${i + 1}: ${p.project_title}`,
            `${studentName} · ${studentEmail} · ${p.status || "Enquiry received"}`
        );

        const details = [

            `Student: ${safeText(studentName)}`,
            `Email: ${safeText(studentEmail)}`,
            `Degree: ${safeText(p.degree || profile.degree)}`,
            `College: ${safeText(profile.university)}`,
            `Research area: ${safeText(p.research_area)}`,
            `Programming: ${safeText(p.programming_language)}`,
            `Description: ${safeText(p.description)}`,
            `Updated: ${formatDate(p.updated_at)}`

        ];

        details.forEach(line => {
            accordion.body.appendChild(
                createElement("p", line)
            );
        });

        // Status selection

        const statusHeading = createElement(
            "h4",
            "Update Project Status"
        );

        const select = document.createElement("select");

        const statuses = [
            "Enquiry received",
            "Under Review",
            "In Progress",
            "On Hold",
            "Completed",
            "Rejected"
        ];

        const currentStatus =
            p.status || "Enquiry received";

        statuses.forEach(value => {

            const option = document.createElement("option");

            option.value = value;
            option.textContent = value;
            option.selected = value === currentStatus;

            select.appendChild(option);

        });

        // Update button

        const button = createElement(
            "button",
            "Update Status",
            "btn btn-primary"
        );

        button.type = "button";

        const note = createElement("p", "");

        button.addEventListener("click", async () => {

            button.disabled = true;
            button.textContent = "Updating...";

            const newStatus = select.value;

            const { error } = await supabaseClient
                .from("student_projects")
                .update({
                    status: newStatus,
                    updated_at: new Date().toISOString()
                })
                .eq("id", p.id);

            if (error) {

                note.textContent =
                    "Update failed: " + error.message;

                note.style.color = "#b42318";

            } else {

                p.status = newStatus;
                p.updated_at = new Date().toISOString();

                note.textContent =
                    "Project status updated successfully.";

                note.style.color = "green";

                // Update the enquiry heading
                const subtitle =
                    accordion.details.querySelector(
                        ".admin-accordion-description"
                    );

                if (subtitle) {
                    subtitle.textContent =
                        `${studentName} · ${studentEmail} · ${newStatus}`;
                }

                // Update pending enquiry count
                const pending = adminCache.enquiries.filter(x =>
                    !["Completed", "Rejected"].includes(
                        (x.status || "").toLowerCase() === "completed"
                            ? "Completed"
                            : (x.status || "").toLowerCase() === "rejected"
                                ? "Rejected"
                                : ""
                    )
                ).length;

                $("adminPendingEnquiries").textContent = pending;

            }

            button.disabled = false;
            button.textContent = "Update Status";

        });

        accordion.body.append(
            statusHeading,
            select,
            button,
            note
        );

        host.appendChild(accordion.details);

    });

}

function renderAdminEnquiries(studentMap) {

    const host = $("adminEnquiryList");
    host.replaceChildren();

    const statusFilter = $("adminStatusFilter").value;
    const areaFilter = $("adminAreaFilter").value;

    const filtered = adminCache.enquiries.filter(p =>
        (!statusFilter || p.status === statusFilter) &&
        (!areaFilter || p.research_area === areaFilter)
    );

    if (!filtered.length) {
        host.textContent =
            "No enquiries match the selected filters.";
        return;
    }

    filtered.forEach((p, i) => {

        const student = studentMap.get(p.student_id) || {};
        const profile = student.profile || {};

        const studentName =
            profile.full_name || "Student";

        const studentEmail =
            student.email || "Email unavailable";

        const accordion = createAdminAccordion(
            `Enquiry ${i + 1}: ${p.project_title}`,
            `${studentName} · ${studentEmail} · ${p.status || "Enquiry received"}`
        );

        const details = [

            `Student: ${safeText(studentName)}`,
            `Email: ${safeText(studentEmail)}`,
            `Degree: ${safeText(p.degree || profile.degree)}`,
            `College: ${safeText(profile.university)}`,
            `Research area: ${safeText(p.research_area)}`,
            `Programming: ${safeText(p.programming_language)}`,
            `Description: ${safeText(p.description)}`,
            `Updated: ${formatDate(p.updated_at)}`

        ];

        details.forEach(line => {
            accordion.body.appendChild(
                createElement("p", line)
            );
        });

        // Status selection

        const statusHeading = createElement(
            "h4",
            "Update Project Status"
        );

        const select = document.createElement("select");

        const statuses = [
            "Enquiry received",
            "Under Review",
            "In Progress",
            "On Hold",
            "Completed",
            "Rejected"
        ];

        const currentStatus =
            p.status || "Enquiry received";

        statuses.forEach(value => {

            const option = document.createElement("option");

            option.value = value;
            option.textContent = value;
            option.selected = value === currentStatus;

            select.appendChild(option);

        });

        // Update button

        const button = createElement(
            "button",
            "Update Status",
            "btn btn-primary"
        );

        button.type = "button";

        const note = createElement("p", "");

        button.addEventListener("click", async () => {

            button.disabled = true;
            button.textContent = "Updating...";

            const newStatus = select.value;

            const { error } = await supabaseClient
                .from("student_projects")
                .update({
                    status: newStatus,
                    updated_at: new Date().toISOString()
                })
                .eq("id", p.id);

            if (error) {

                note.textContent =
                    "Update failed: " + error.message;

                note.style.color = "#b42318";

            } else {

                p.status = newStatus;
                p.updated_at = new Date().toISOString();

                note.textContent =
                    "Project status updated successfully.";

                note.style.color = "green";

                // Update the enquiry heading
                const subtitle =
                    accordion.details.querySelector(
                        ".admin-accordion-description"
                    );

                if (subtitle) {
                    subtitle.textContent =
                        `${studentName} · ${studentEmail} · ${newStatus}`;
                }

                // Update pending enquiry count
                const pending = adminCache.enquiries.filter(x =>
                    !["Completed", "Rejected"].includes(
                        (x.status || "").toLowerCase() === "completed"
                            ? "Completed"
                            : (x.status || "").toLowerCase() === "rejected"
                                ? "Rejected"
                                : ""
                    )
                ).length;

                $("adminPendingEnquiries").textContent = pending;

            }

            button.disabled = false;
            button.textContent = "Update Status";

        });

        accordion.body.append(
            statusHeading,
            select,
            button,
            note
        );

        host.appendChild(accordion.details);

    });

}


function renderAdminCourses(){
  const host=$("adminCourseList");host.replaceChildren();
  if(!adminCache.courses.length){host.textContent="No courses created yet.";return;}
  adminCache.courses.forEach(c=>{
    const card=adminCard(c.title,[
      `Subject: ${safeText(c.subject)}`,`Level: ${safeText(c.level)}`,
      `Fee: ₹${Number(c.fee||0).toFixed(2)}`,`Delivery: ${c.delivery_mode}`,
      `Status: ${c.is_published?"Published":"Unpublished"}`,
      `Duration: ${safeText(c.duration)}`,`Description: ${safeText(c.description)}`
    ]);
    const edit=createElement("button","Edit","btn btn-outline");edit.type="button";
    edit.addEventListener("click",()=>fillCourseForm(c));
    const toggle=createElement("button",c.is_published?"Unpublish":"Publish","btn btn-primary");toggle.type="button";
    toggle.addEventListener("click",()=>updateCourse(c.id,{is_published:!c.is_published}));
    const del=createElement("button","Delete","btn btn-outline");del.type="button";
    del.addEventListener("click",async()=>{if(confirm("Delete this course and its resources/enrolments?"))await deleteRecord("courses",c.id);});
    card.append(edit,toggle,del);host.appendChild(card);
  });
}

function fillCourseForm(c){
  $("courseId").value=c.id;$("courseTitle").value=c.title||"";
  $("courseSubject").value=c.subject||"";$("courseDescription").value=c.description||"";
  $("courseSyllabus").value=c.syllabus||"";$("courseDuration").value=c.duration||"";
  $("courseLevel").value=c.level||"Beginner";$("courseFee").value=c.fee||0;
  $("courseDelivery").value=c.delivery_mode||"mathlab";
  $("courseExternalUrl").value=c.external_lms_url||"";$("coursePublish").checked=!!c.is_published;
  $("adminCoursesPanel").scrollIntoView({behavior:"smooth"});
}
async function updateCourse(id,patch){
  const {error}=await supabaseClient.from("courses").update({...patch,updated_at:new Date().toISOString()}).eq("id",id);
  $("adminCourseMessage").textContent=error?error.message:"Course updated.";
  if(!error)await refreshAdmin();
}
async function deleteRecord(table,id){
  const {error}=await supabaseClient.from(table).delete().eq("id",id);
  if(error){$("adminPortalMessage").textContent=error.message;return;}
  await refreshAdmin();
}
function renderAdminCatalogue(){
  const host=$("adminCatalogueList");host.replaceChildren();
  if(!adminCache.catalogue.length){host.textContent="No catalogue projects yet.";return;}
  adminCache.catalogue.forEach(p=>{
    const card=adminCard(p.project_title,[`Research area: ${p.research_area}`,`Description: ${safeText(p.description)}`,`Status: ${p.is_active?"Available":"Inactive"}`]);
    const edit=createElement("button","Edit","btn btn-outline");edit.type="button";
    edit.addEventListener("click",()=>{$("catalogProjectId").value=p.id;$("catalogProjectTitle").value=p.project_title;$("catalogProjectArea").value=p.research_area;$("catalogProjectDescription").value=p.description||"";$("catalogProjectActive").checked=p.is_active;});
    const toggle=createElement("button",p.is_active?"Deactivate":"Activate","btn btn-primary");toggle.type="button";
    toggle.addEventListener("click",async()=>{const {error}=await supabaseClient.from("available_projects").update({is_active:!p.is_active,updated_at:new Date().toISOString()}).eq("id",p.id);$("adminProjectMessage").textContent=error?error.message:"Project catalogue updated.";if(!error)await refreshAdmin();});
    const del=createElement("button","Delete","btn btn-outline");del.type="button";del.addEventListener("click",()=>{if(confirm("Delete this catalogue entry?"))deleteRecord("available_projects",p.id);});
    card.append(edit,toggle,del);host.appendChild(card);
  });
}
function renderAdminEnrolments(studentMap,courseMap){
  const host=$("adminEnrolmentList");host.replaceChildren();
  if(!adminCache.enrolments.length){host.textContent="No enrolment requests yet.";return;}
  adminCache.enrolments.forEach(e=>{
    const s=studentMap.get(e.student_id)||{},pr=s.profile||{},c=courseMap.get(e.course_id)||{};
    const card=adminCard(c.title||"Course enrolment",[
      `Student: ${safeText(pr.full_name)}`,`Email: ${safeText(s.email)}`,
      `Status: ${e.status}`,`Requested: ${formatDate(e.enrolled_at)}`
    ]);
    const sel=document.createElement("select");
    ["pending","active","completed","cancelled"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;o.selected=e.status===v;sel.appendChild(o);});
    const btn=createElement("button","Save Enrolment Status","btn btn-primary");btn.type="button";
    btn.addEventListener("click",async()=>{const {error}=await supabaseClient.from("course_enrolments").update({status:sel.value}).eq("id",e.id);card.appendChild(createElement("p",error?error.message:"Enrolment updated."));if(!error)e.status=sel.value;});
    card.append(sel,btn);host.appendChild(card);
  });
}
function populateResourceCourses(){
  const sel=$("resourceCourse");sel.replaceChildren();
  const first=document.createElement("option");first.value="";first.textContent="Select course";sel.append(first);
  adminCache.courses.forEach(c=>{const o=document.createElement("option");o.value=c.id;o.textContent=c.title;sel.append(o);});
}
function renderAdminResources(courseMap,studentMap){
  const host=$("adminResourceList");host.replaceChildren();
  if(!adminCache.resources.length){host.textContent="No learning resources added.";return;}
  adminCache.resources.forEach(r=>{
    const c=courseMap.get(r.course_id)||{};
    const card=adminCard(r.title,[`Course: ${safeText(c.title)}`,`Type: ${r.resource_type}`,`URL: ${r.resource_url}`,`Description: ${safeText(r.description)}`]);
    const del=createElement("button","Delete Resource","btn btn-outline");del.type="button";del.addEventListener("click",()=>{if(confirm("Delete this resource?"))deleteRecord("course_resources",r.id);});
    card.append(del);host.appendChild(card);
  });
}
function renderAdminPayments(studentMap){
  const host=$("adminPaymentList");host.replaceChildren();
  if(!adminCache.payments.length){host.textContent="No payment records available.";return;}
  adminCache.payments.forEach((p,i)=>{
    const s=studentMap.get(p.student_id)||{},pr=s.profile||{};
    host.appendChild(adminCard(`Payment ${i+1}`,[`Student: ${safeText(pr.full_name)}`,`Email: ${safeText(s.email)}`,
      `Service: ${safeText(p.service)}`,`Amount: ${p.currency||"INR"} ${(Number(p.amount||0)/100).toFixed(2)}`,
      `Status: ${safeText(p.status)}`,`Date: ${formatDate(p.created_at)}`,
      `Order ID: ${safeText(p.razorpay_order_id)}`,`Payment ID: ${safeText(p.razorpay_payment_id)}`]));
  });
}
async function refreshAdmin(){
  const {data:{user}}=await supabaseClient.auth.getUser();
  if(user)await loadAdminPortal(user);
}

async function loadStudentLearning(user){
  const [coursesR,projectsR,enrolR,resourcesR]=await Promise.all([
    supabaseClient.from("courses").select("*").eq("is_published",true).order("created_at",{ascending:false}),
    supabaseClient.from("available_projects").select("*").eq("is_active",true).order("created_at",{ascending:false}),
    supabaseClient.from("course_enrolments").select("*").eq("student_id",user.id),
    supabaseClient.from("course_resources").select("*")
  ]);
  const cHost=$("studentCourseList"),pHost=$("studentAvailableProjects"),rHost=$("studentLearningResources");
  cHost.replaceChildren();pHost.replaceChildren();rHost.replaceChildren();
  if(coursesR.error){cHost.textContent=coursesR.error.message;}else if(!coursesR.data.length){cHost.textContent="No courses are currently published.";}
  else coursesR.data.forEach(c=>{
    const card=adminCard(c.title,[`Subject: ${safeText(c.subject)}`,`Description: ${safeText(c.description)}`,
      `Duration: ${safeText(c.duration)}`,`Level: ${safeText(c.level)}`,`Fee: ${Number(c.fee||0)===0?"Free":"₹"+Number(c.fee).toFixed(2)}`,
      `Delivery: ${c.delivery_mode}`]);
    if(c.external_lms_url){const a=document.createElement("a");a.href=c.external_lms_url;a.target="_blank";a.rel="noopener noreferrer";a.textContent="Open external LMS";card.append(a);}
    const already=(enrolR.data||[]).find(e=>e.course_id===c.id);
    if(already){card.appendChild(createElement("p",`Enrolment: ${already.status}`));}
    else{const b=createElement("button","Request Enrolment","btn btn-primary");b.type="button";b.addEventListener("click",async()=>{
      b.disabled=true;const {error}=await supabaseClient.from("course_enrolments").insert({course_id:c.id,student_id:user.id,status:"pending"});
      b.textContent=error?"Try Again":"Request Sent";if(error)b.disabled=false;
      else await loadStudentLearning(user);
    });card.append(b);}
    cHost.append(card);
  });
  if(projectsR.error){pHost.textContent=projectsR.error.message;}else if(!projectsR.data.length){pHost.textContent="No projects are currently published.";}
  else projectsR.data.forEach(p=>pHost.append(adminCard(p.project_title,[`Research area: ${p.research_area}`,safeText(p.description)])));
  if(resourcesR.error){rHost.textContent=resourcesR.error.message;}
  else{
    const activeIds=new Set((enrolR.data||[]).filter(e=>["active","completed"].includes(e.status)).map(e=>e.course_id));
    const available=(resourcesR.data||[]).filter(r=>activeIds.has(r.course_id));
    if(!available.length)rHost.textContent="Resources will appear after your enrolment is approved.";
    else available.forEach(r=>{
      const card=adminCard(r.title,[`Type: ${r.resource_type}`,safeText(r.description)]);
      const a=document.createElement("a");a.href=r.resource_url;a.target="_blank";a.rel="noopener noreferrer";a.textContent="Open resource";card.append(a);rHost.append(card);
    });
  }
}

// Admin tab navigation
document.querySelectorAll(".admin-tab").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".admin-tab").forEach(x=>x.classList.toggle("active",x===btn));
  document.querySelectorAll(".admin-panel").forEach(panel=>panel.classList.toggle("hidden",panel.id!==btn.dataset.panel));
}));

$("adminStudentSearch").addEventListener("input",renderAdminStudents);
$("adminStatusFilter").addEventListener("change",()=>refreshAdmin());
$("adminAreaFilter").addEventListener("change",()=>refreshAdmin());

function populateResearchAreas(){
  const sel=$("adminAreaFilter"),current=sel.value;
  const values=[...new Set(adminCache.enquiries.map(p=>p.research_area).filter(Boolean))];
  sel.replaceChildren();const all=document.createElement("option");all.value="";all.textContent="All research areas";sel.append(all);
  values.forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;sel.append(o);});
  sel.value=current;
}

// Course form create/update
$("adminCourseForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const id=$("courseId").value;
  const row={title:$("courseTitle").value.trim(),subject:$("courseSubject").value.trim(),
    description:$("courseDescription").value.trim(),syllabus:$("courseSyllabus").value.trim(),
    duration:$("courseDuration").value.trim(),level:$("courseLevel").value,
    fee:Number($("courseFee").value),delivery_mode:$("courseDelivery").value,
    external_lms_url:$("courseExternalUrl").value.trim()||null,is_published:$("coursePublish").checked};
  const q=id?supabaseClient.from("courses").update({...row,updated_at:new Date().toISOString()}).eq("id",id)
    :supabaseClient.from("courses").insert(row);
  const {error}=await q;
  $("adminCourseMessage").textContent=error?error.message:"Course saved successfully.";
  if(!error){$("adminCourseForm").reset();$("courseId").value="";$("courseFee").value=0;await refreshAdmin();}
});
$("courseCancelEdit").addEventListener("click",()=>{$("adminCourseForm").reset();$("courseId").value="";$("courseFee").value=0;});
$("adminProjectForm").addEventListener("submit",async e=>{
  e.preventDefault();const id=$("catalogProjectId").value;
  const row={project_title:$("catalogProjectTitle").value.trim(),research_area:$("catalogProjectArea").value.trim(),
    description:$("catalogProjectDescription").value.trim(),is_active:$("catalogProjectActive").checked};
  const q=id?supabaseClient.from("available_projects").update({...row,updated_at:new Date().toISOString()}).eq("id",id)
    :supabaseClient.from("available_projects").insert(row);
  const {error}=await q;$("adminProjectMessage").textContent=error?error.message:"Project saved successfully.";
  if(!error){$("adminProjectForm").reset();$("catalogProjectId").value="";$("catalogProjectActive").checked=true;await refreshAdmin();}
});
$("projectCancelEdit").addEventListener("click",()=>{$("adminProjectForm").reset();$("catalogProjectId").value="";$("catalogProjectActive").checked=true;});
$("adminResourceForm").addEventListener("submit",async e=>{
  e.preventDefault();const row={course_id:$("resourceCourse").value,title:$("resourceTitle").value.trim(),
    resource_type:$("resourceType").value,resource_url:$("resourceUrl").value.trim(),
    description:$("resourceDescription").value.trim(),display_order:Number($("resourceOrder").value||0)};
  const {error}=await supabaseClient.from("course_resources").insert(row);
  $("adminResourceMessage").textContent=error?error.message:"Resource added.";
  if(!error){$("adminResourceForm").reset();$("resourceOrder").value=0;await refreshAdmin();}
});

// Excel-compatible CSV exports
document.querySelectorAll("[data-export]").forEach(btn=>btn.addEventListener("click",()=>{
  const kind=btn.dataset.export, file=(name,rows)=>csvDownload(`MATHLAB_${name}_${new Date().toISOString().slice(0,10)}.csv`,rows);
  if(kind==="students")file("Students",adminCache.students.map(s=>({name:s.profile?.full_name,email:s.email,mobile:s.profile?.phone,degree:s.profile?.degree,college:s.profile?.university,research_interest:s.profile?.interest,registered:s.created_at,user_id:s.user_id})));
  if(kind==="projects")file("Enquiries",adminCache.enquiries);
  if(kind==="catalog")file("Project_Catalogue",adminCache.catalogue);
  if(kind==="courses")file("Courses",adminCache.courses);
  if(kind==="enrolments")file("Enrolments",adminCache.enrolments);
  if(kind==="payments")file("Payments",adminCache.payments);
}));

// ============================================
// MATHLAB - STUDENT DASHBOARD ACCORDION
// ============================================

(function initStudentDashboardAccordions() {

    const dashboard = document.getElementById("dashboard");

    if (!dashboard) return;

    function makeAccordion(element, title, description, id) {

        if (!element) return null;

        // Avoid creating duplicate accordions
        if (element.parentElement?.closest("details.student-accordion")) {
            return element.parentElement.closest("details.student-accordion");
        }

        const accordion = document.createElement("details");
        accordion.className = "student-accordion";
        accordion.id = id;

        const summary = document.createElement("summary");
        summary.className = "student-accordion-heading";

        const headingContent = document.createElement("span");
        headingContent.className = "student-accordion-title";
        headingContent.textContent = title;

        const descriptionText = document.createElement("small");
        descriptionText.className = "student-accordion-description";
        descriptionText.textContent = description;

        const arrow = document.createElement("span");
        arrow.className = "student-accordion-arrow";
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "+";

        const headingGroup = document.createElement("span");
        headingGroup.className = "student-accordion-heading-group";

        headingGroup.append(headingContent, descriptionText);
        summary.append(headingGroup, arrow);

        const body = document.createElement("div");
        body.className = "student-accordion-body";

        const parent = element.parentNode;

        if (!parent) return null;

        parent.insertBefore(accordion, element);

        accordion.append(summary, body);
        body.appendChild(element);

        accordion.addEventListener("toggle", () => {
            arrow.textContent = accordion.open ? "−" : "+";
        });

        return accordion;
    }

    // 1. Edit Profile
    const profileAccordion = makeAccordion(
        document.getElementById("editProfile"),
        "Edit My Profile",
        "Update your personal and academic information.",
        "studentProfileAccordion"
    );

    // 2. Project Enquiry
    makeAccordion(
        document.getElementById("projectEnquiry"),
        "Submit a Project Enquiry",
        "Tell us about your research interests.",
        "studentEnquiryAccordion"
    );

    // 3. Mentoring Payment
    const paymentButton = document.getElementById("payBtn");

    if (paymentButton) {
        makeAccordion(
            paymentButton.closest(".payment-box"),
            "Make a Mentoring Payment",
            "Select a service and proceed with payment.",
            "studentPaymentAccordion"
        );
    }

    // 4. Available Courses
    makeAccordion(
        document.getElementById("studentCourseCatalogue"),
        "Available Courses",
        "Explore published MATHLAB courses.",
        "studentCoursesAccordion"
    );

    // 5. Available Projects
    makeAccordion(
        document.getElementById("studentProjectCatalogue"),
        "Available Research Projects",
        "Explore published research topics.",
        "studentProjectsAccordion"
    );

    // 6. Learning Resources
    const resources = document.getElementById("studentLearningResources");

    if (resources) {
        makeAccordion(
            resources.closest(".payment-box"),
            "My Course Learning Resources",
            "Access your approved videos, notes and assignments.",
            "studentResourcesAccordion"
        );
    }

    // Add an Edit Profile button to the profile summary card
    const profileDetails = document.getElementById("profileDetails");

    if (profileDetails && profileAccordion) {

        const profileCard = profileDetails.closest(".dash-card");

        if (
            profileCard &&
            !profileCard.querySelector(".open-profile-editor")
        ) {

            const editButton = document.createElement("button");

            editButton.type = "button";
            editButton.className =
                "btn btn-outline open-profile-editor";

            editButton.textContent = "Edit Profile";

            editButton.addEventListener("click", () => {

                profileAccordion.open = true;

                profileAccordion.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

            });

            profileCard.appendChild(editButton);
        }
    }

})();

// ============================================
// MATHLAB - STUDENT DASHBOARD ACCORDIONS
// ============================================

(function initStudentDashboardAccordions() {

    const dashboard = document.getElementById("dashboard");
    if (!dashboard) return;

    function makeAccordion(element, title, description, id) {
        if (!element) return null;

        const existing = element.closest("details.student-accordion");
        if (existing) return existing;

        const accordion = document.createElement("details");
        accordion.className = "student-accordion";
        accordion.id = id;

        const summary = document.createElement("summary");
        summary.className = "student-accordion-heading";

        const headingGroup = document.createElement("span");
        headingGroup.className = "student-accordion-heading-group";

        const heading = document.createElement("span");
        heading.className = "student-accordion-title";
        heading.textContent = title;

        const descriptionText = document.createElement("small");
        descriptionText.className = "student-accordion-description";
        descriptionText.textContent = description;

        const arrow = document.createElement("span");
        arrow.className = "student-accordion-arrow";
        arrow.textContent = "+";

        headingGroup.append(heading, descriptionText);
        summary.append(headingGroup, arrow);

        const body = document.createElement("div");
        body.className = "student-accordion-body";

        const parent = element.parentNode;
        if (!parent) return null;

        parent.insertBefore(accordion, element);
        accordion.append(summary, body);
        body.appendChild(element);

        accordion.addEventListener("toggle", () => {
            arrow.textContent = accordion.open ? "−" : "+";
        });

        return accordion;
    }

    // 1. MY PROFILE SUMMARY
    const profileDetails = document.getElementById("profileDetails");
    if (profileDetails) {
        makeAccordion(
            profileDetails.closest(".dash-card"),
            "My Profile",
            "View your personal and academic details.",
            "studentProfileSummaryAccordion"
        );
    }

    // 2. PROJECT PROGRESS SUMMARY
    const projectDetails = document.getElementById("projectDetails");
    if (projectDetails) {
        makeAccordion(
            projectDetails.closest(".dash-card"),
            "Project Progress",
            "Track your submitted project enquiries and status.",
            "studentProjectProgressAccordion"
        );
    }

    // 3. PAYMENT SUMMARY
    const paymentDetails = document.getElementById("paymentDetails");
    if (paymentDetails) {
        makeAccordion(
            paymentDetails.closest(".dash-card"),
            "Payments",
            "View your payment history and status.",
            "studentPaymentsSummaryAccordion"
        );
    }

    // 4. EDIT PROFILE
    const profileAccordion = makeAccordion(
        document.getElementById("editProfile"),
        "Edit My Profile",
        "Update your personal and academic information.",
        "studentProfileEditorAccordion"
    );

    // 5. PROJECT ENQUIRY
    makeAccordion(
        document.getElementById("projectEnquiry"),
        "Submit a Project Enquiry",
        "Tell us about your research interests.",
        "studentEnquiryAccordion"
    );

    // 6. MENTORING PAYMENT
    const paymentButton = document.getElementById("payBtn");
    if (paymentButton) {
        makeAccordion(
            paymentButton.closest(".payment-box"),
            "Make a Mentoring Payment",
            "Select a service and proceed with payment.",
            "studentPaymentAccordion"
        );
    }

    // 7. AVAILABLE COURSES
    makeAccordion(
        document.getElementById("studentCourseCatalogue"),
        "Available Courses",
        "Explore published MATHLAB courses.",
        "studentCoursesAccordion"
    );

    // 8. AVAILABLE RESEARCH PROJECTS
    makeAccordion(
        document.getElementById("studentProjectCatalogue"),
        "Available Research Projects",
        "Explore published research topics.",
        "studentProjectsAccordion"
    );

    // 9. LEARNING RESOURCES
    const resources = document.getElementById("studentLearningResources");
    if (resources) {
        makeAccordion(
            resources.closest(".payment-box"),
            "My Course Learning Resources",
            "Access approved videos, notes and assignments.",
            "studentResourcesAccordion"
        );
    }

    // EDIT PROFILE BUTTON IN PROFILE SUMMARY
    if (profileDetails && profileAccordion) {
        const profileCard = profileDetails.closest(".student-accordion-body");

        if (profileCard && !profileCard.querySelector(".open-profile-editor")) {
            const editButton = document.createElement("button");

            editButton.type = "button";
            editButton.className = "btn btn-outline open-profile-editor";
            editButton.textContent = "Edit Profile";

            editButton.addEventListener("click", () => {
                profileAccordion.open = true;
                profileAccordion.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            });

            profileCard.appendChild(editButton);
        }
    }

})();

// ============================================
// MATHLAB - STUDENT DASHBOARD ACCORDIONS
// ============================================

(function initStudentDashboardAccordions() {

    const dashboard = document.getElementById("dashboard");
    if (!dashboard) return;

    function makeAccordion(element, title, description, id) {
        if (!element) return null;

        const existing = element.closest("details.student-accordion");
        if (existing) return existing;

        const accordion = document.createElement("details");
        accordion.className = "student-accordion";
        accordion.id = id;

        const summary = document.createElement("summary");
        summary.className = "student-accordion-heading";

        const headingGroup = document.createElement("span");
        headingGroup.className = "student-accordion-heading-group";

        const heading = document.createElement("span");
        heading.className = "student-accordion-title";
        heading.textContent = title;

        const descriptionText = document.createElement("small");
        descriptionText.className = "student-accordion-description";
        descriptionText.textContent = description;

        const arrow = document.createElement("span");
        arrow.className = "student-accordion-arrow";
        arrow.textContent = "+";

        headingGroup.append(heading, descriptionText);
        summary.append(headingGroup, arrow);

        const body = document.createElement("div");
        body.className = "student-accordion-body";

        const parent = element.parentNode;
        if (!parent) return null;

        parent.insertBefore(accordion, element);
        accordion.append(summary, body);
        body.appendChild(element);

        accordion.addEventListener("toggle", () => {
            arrow.textContent = accordion.open ? "−" : "+";
        });

        return accordion;
    }

    // 1. MY PROFILE SUMMARY
    const profileDetails = document.getElementById("profileDetails");
    if (profileDetails) {
        makeAccordion(
            profileDetails.closest(".dash-card"),
            "My Profile",
            "View your personal and academic details.",
            "studentProfileSummaryAccordion"
        );
    }

    // 2. PROJECT PROGRESS SUMMARY
    const projectDetails = document.getElementById("projectDetails");
    if (projectDetails) {
        makeAccordion(
            projectDetails.closest(".dash-card"),
            "Project Progress",
            "Track your submitted project enquiries and status.",
            "studentProjectProgressAccordion"
        );
    }

    // 3. PAYMENT SUMMARY
    const paymentDetails = document.getElementById("paymentDetails");
    if (paymentDetails) {
        makeAccordion(
            paymentDetails.closest(".dash-card"),
            "Payments",
            "View your payment history and status.",
            "studentPaymentsSummaryAccordion"
        );
    }

    // 4. EDIT PROFILE
    const profileAccordion = makeAccordion(
        document.getElementById("editProfile"),
        "Edit My Profile",
        "Update your personal and academic information.",
        "studentProfileEditorAccordion"
    );

    // 5. PROJECT ENQUIRY
    makeAccordion(
        document.getElementById("projectEnquiry"),
        "Submit a Project Enquiry",
        "Tell us about your research interests.",
        "studentEnquiryAccordion"
    );

    // 6. MENTORING PAYMENT
    const paymentButton = document.getElementById("payBtn");
    if (paymentButton) {
        makeAccordion(
            paymentButton.closest(".payment-box"),
            "Make a Mentoring Payment",
            "Select a service and proceed with payment.",
            "studentPaymentAccordion"
        );
    }

    // 7. AVAILABLE COURSES
    makeAccordion(
        document.getElementById("studentCourseCatalogue"),
        "Available Courses",
        "Explore published MATHLAB courses.",
        "studentCoursesAccordion"
    );

    // 8. AVAILABLE RESEARCH PROJECTS
    makeAccordion(
        document.getElementById("studentProjectCatalogue"),
        "Available Research Projects",
        "Explore published research topics.",
        "studentProjectsAccordion"
    );

    // 9. LEARNING RESOURCES
    const resources = document.getElementById("studentLearningResources");
    if (resources) {
        makeAccordion(
            resources.closest(".payment-box"),
            "My Course Learning Resources",
            "Access approved videos, notes and assignments.",
            "studentResourcesAccordion"
        );
    }

    // EDIT PROFILE BUTTON IN PROFILE SUMMARY
    if (profileDetails && profileAccordion) {
        const profileCard = profileDetails.closest(".student-accordion-body");

        if (profileCard && !profileCard.querySelector(".open-profile-editor")) {
            const editButton = document.createElement("button");

            editButton.type = "button";
            editButton.className = "btn btn-outline open-profile-editor";
            editButton.textContent = "Edit Profile";

            editButton.addEventListener("click", () => {
                profileAccordion.open = true;
                profileAccordion.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            });

            profileCard.appendChild(editButton);
        }
    }

})();

// ============================================================
// END STAGE 12
// ============================================================


// ============================================
// END OF MATHLAB APPLICATION
// ============================================
