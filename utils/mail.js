import nodemailer from "nodemailer";
// import dotenv from "dotenv";
// const nodemailer = require("nodemailer");



// const transporter = nodemailer.createTransport({
//     service: "gmail",
//     auth: {
//         user: process.env.EMAIL_USER,
//         pass: process.env.EMAIL_PASSWORD,
//     },
// });

const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false, // 465 = true hota hai, 587 = false
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

export async function sendTaskAssignedMail({
    to,
    username,
    taskName,
    startTime,
    dueTime,
    info,
    userId
}) {
    return transporter.sendMail({
        from: `"DME System" <${process.env.EMAIL_USER}>`,
        to,
        subject: "Task Assigned",
        html: `
      <p>Hello ${username},</p>
      <p>A new task has been assigned to you.</p>
      <p><b>Task:</b> ${taskName}</p>
      <p><b>Start:</b> ${startTime}</p>
      <p><b>Due:</b> ${dueTime}</p>
      <p><b>For More Information, Please visit: </b> ${info}</p>
      <p>DME System, AMRIT CEMENT LIMITED 
Unit-101,Suncity Business Tower, Golf Course Rd, Suncity, Sector 54, Gurugram, Haryana 122003</p>
    `,
    });
}
