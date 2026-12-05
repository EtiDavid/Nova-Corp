interface Guide {
  intro: string;
  example: {
    title: string;
    steps: [label: string, explanation: string][];
    takeaway: string;
  };
  topics: [title: string, explanation: string, flowIds?: string[]][];
  evidence: [label: string, path: string][];
}

export const capabilityGuides: Record<string, Guide> = {
  network: {
    intro: "The network connects work computers to the services employees need. It also keeps sensitive systems separate. For example, an employee can open a shared folder from home, while managing the lab requires a different connection.",
    example: {
      title: "Opening a shared folder from home",
      steps: [
        ["Employee laptop", "The laptop starts outside the lab and connects through WireGuard, an encrypted VPN."],
        ["pfSense firewall", "The firewall checks where the laptop is connecting and which service it is asking for."],
        ["Company file server", "The permitted connection reaches the file server, which checks the employee’s folder access."]
      ],
      takeaway: "The employee connection can reach approved work services. The management network has a separate route for administrators."
    },
    topics: [
      ["Why split the network?", "A VLAN is a separate network carried by shared equipment. The lab uses five for management, infrastructure servers, applications, employee devices, and a reserved area called a DMZ for services that may need outside access. pfSense controls traffic between those areas.", ["vlan"]],
      ["How do devices get their settings?", "DHCP gives a computer an address and tells it which gateway and DNS servers to use. The gateway directs traffic to another network. DNS supplies the address behind a name, such as the file server’s name."],
      ["How do employees work remotely?", "The employee VPN lets an approved device reach services such as sign-in and file sharing. Each service still checks the employee’s account.", ["remote-employee", "employee-denied"]],
      ["How do administrators connect?", "Administrators use a separate VPN with rules for specific management services. Reaching a sign-in page is one step. The service still checks the administrator account.", ["remote-admin"]],
      ["What happens when the public address changes?", "Dynamic DNS updates the address behind a stable VPN name. The laptop looks up that name before connecting to the lab router.", ["ddns"]],
      ["What about a branch office?", "The roadmap includes an optional link between two sites. That would connect selected networks at a branch to selected networks at the main site."]
    ],
    evidence: [["Network foundation", "changes/CR-002/"], ["Employee VPN", "changes/CR-007/"], ["Separate administrator access", "changes/CR-016/"], ["Network zones and firewall rules", "network/"], ["Full illustrated administrator access journal", "pdf-journals/Journal-CR-016.pdf"]]
  },
  virtualization: {
    intro: "Virtualization lets one physical computer run several separate computers in software. Nova Corp uses it to give the firewall, Windows servers and employee workstation their own environments while sharing one physical host.",
    example: {
      title: "From one physical computer to a company lab",
      steps: [
        ["Physical Windows host", "The host supplies the processor, memory and disks."],
        ["VMware Workstation", "VMware runs a virtual computer that hosts Proxmox."],
        ["Proxmox", "Proxmox runs the lab’s virtual machines and connects them through virtual switches."],
        ["Lab computers", "The firewall, sign-in servers, file server and office workstation each have a separate role."]
      ],
      takeaway: "The virtual machines can be managed separately. An outage of the physical host affects all of them."
    },
    topics: [
      ["What does Proxmox manage?", "Proxmox allocates processor time, memory, virtual disks and network adapters to each machine. Running Proxmox inside VMware is called nested virtualization.", ["host"]],
      ["How do machines connect?", "Virtual adapters connect guests to software switches called bridges. One bridge leads toward the upstream network. Another carries the separated networks inside the lab."],
      ["Where do the virtual disks live?", "The guests use virtual disks backed by storage on the host. A snapshot can capture a point in time for a quick rollback. A backup copy on separate storage is needed to recover if the original storage is lost."],
      ["How can the host be reached during a firewall outage?", "The VMware console provides a way to reach Proxmox from the physical host when the normal management network is unavailable."],
      ["What other platforms are planned?", "Hyper-V and vSphere are optional practice platforms on the roadmap."]
    ],
    evidence: [["Proxmox setup and backup checks", "changes/CR-001/"], ["Proxmox host details", "systems/nova-prox01/"], ["Firewall recovery and console access", "changes/CR-016/"]]
  },
  files: {
    intro: "Shared file services keep team documents in one place. Employees can open the same folder from an approved computer, and the file server decides who can read or change the files.",
    example: {
      title: "Moyo opens the IT folder",
      steps: [
        ["Employee workstation", "Moyo signs in with his company account and opens the company shares."],
        ["Company shares", "The shared folder name directs his computer to the file server."],
        ["File server", "FILES01 checks Moyo’s access and lets him edit files in the IT folder."]
      ],
      takeaway: "Reaching the file server and having permission to a particular folder are two separate checks."
    },
    topics: [
      ["How does the computer open a share?", "SMB is the Windows file-sharing protocol. Share permissions govern access over the network, and NTFS permissions govern what a person can do to files and folders on disk. Both apply when opening a share remotely.", ["share"]],
      ["How do departments get the right folders?", "Access follows the department’s assigned permissions. A mapped drive gives employees a shortcut in File Explorer. The file server still checks the employee’s access when the drive is opened."],
      ["Why give shares a company-wide name?", "DFS provides a common folder name that sends people to the underlying share. The current lab has one file-server target. If that target goes down, the company-wide name alone cannot restore access."],
      ["How can an earlier copy be recovered?", "Shadow Copies keep earlier versions on the file server so a previous version can be restored. Separate backups cover recovery when the server or its storage is lost."],
      ["Why can a file share fail to open?", "A computer may have trouble finding the server, or it may reach the server and be refused access. Checking these separately helps find the right fix.", ["file-faults"]]
    ],
    evidence: [["File server deployment", "changes/CR-008/"], ["Department shares and drive mapping", "changes/CR-009/"], ["DFS and Shadow Copies", "changes/CR-010/"], ["File services and storage records", "files/"]]
  },
  security: {
    intro: "Security limits who can reach sensitive systems and what they can do there. The lab gives employees a route to work services and gives administrators a separate, restricted route to management tools.",
    example: {
      title: "An administrator opens the Proxmox sign-in page",
      steps: [
        ["Administrator laptop", "The laptop uses the dedicated administrator VPN."],
        ["Firewall and host rules", "The rules allow the specific management connection from the approved route."],
        ["Proxmox", "Proxmox checks the administrator’s account before allowing changes."]
      ],
      takeaway: "The VPN, the network rules and the sign-in each check a different part of access."
    },
    topics: [
      ["How is management access limited?", "The administrator VPN and the employee VPN serve different purposes. Rules on pfSense and the Proxmox host limit allowed management traffic. File permissions provide a separate check on what employees can open.", ["defense"]],
      ["Why protect scripts that run automatically?", "Some monitoring scripts run with powerful Windows permissions. The lab restricted who could edit their folders and signed the scripts so Windows could check their source. A broader drive permissions finding remains open.", ["script-acl"]],
      ["What is planned for accounts and devices?", "Separate administrator accounts will limit where powerful accounts can sign in. Windows LAPS will manage local administrator passwords. A planned certificate authority would issue certificates that let devices verify internal services. Later device protections include malware scanning and disk encryption."]
    ],
    evidence: [["Workstation policy", "changes/CR-006/"], ["Management access and script protection", "changes/CR-016/"], ["Account separation preflight", "roadmap/#CR-017"], ["Certificate authority and device security roadmap", "roadmap/"]]
  },
  automation: {
    intro: "Automation handles repeatable admin work in the same way each time. For example, a PowerShell tool can create a company account and assign the employee to the right team without entering every setting by hand.",
    example: {
      title: "Creating an employee account safely",
      steps: [
        ["Employee details", "The administrator supplies the account information and department."],
        ["PowerShell toolkit", "The tool checks the inputs and creates the account with the requested team membership."],
        ["Account and access checks", "The lab verifies the result. If setup fails halfway through, cleanup removes the partial account."]
      ],
      takeaway: "A successful automation must produce the right result and handle a failure cleanly."
    },
    topics: [
      ["Which work is automated?", "PowerShell handles Windows administration, including account creation and group changes. Bash and scheduled Linux checks help with repeatable maintenance on the Proxmox host.", ["partial"]],
      ["How are scheduled scripts trusted?", "A digital signature lets Windows check who signed the script and whether it changed after signing. The lab also limits who can edit script files and checks whether the scheduled job actually ran.", ["signed"]],
      ["What is planned next?", "Pester tests will check PowerShell changes automatically. Ansible is planned to apply the same setup to Linux machines from reusable configuration files."]
    ],
    evidence: [["PowerShell administration toolkit", "changes/CR-011/"], ["Script signing and scheduled checks", "changes/CR-016/"], ["Planned PowerShell tests", "roadmap/#CR-019"], ["Planned Linux provisioning", "roadmap/#CR-023"]]
  },
  monitoring: {
    intro: "Monitoring checks whether systems are doing what they should. For example, a server can still be running even when its backup has stopped. A backup-age check can flag the problem before a restore is needed.",
    example: {
      title: "Spotting a backup that has stopped running",
      steps: [
        ["Scheduled health check", "A local check looks at the date of the most recent successful backup."],
        ["Local warning", "If the backup is too old, the check records a warning for an administrator to investigate."],
        ["Recovery check", "After a new backup finishes, its result and recovery entry are checked."]
      ],
      takeaway: "A warning starts the investigation. A newer successful backup is evidence that backup freshness has recovered."
    },
    topics: [
      ["What does the lab check?", "Local checks look at issues such as backup age, directory replication and host health. Task Scheduler runs Windows checks and the Windows event log records results. Proxmox uses systemd to schedule checks and record results on Linux."],
      ["How does a warning become a finding?", "An administrator checks the underlying evidence before treating an alert as a confirmed fault. A replication warning can have a different cause from an actual failure to copy directory changes.", ["health"]],
      ["What is planned for central monitoring?", "A central monitoring system would collect checks in one place. The roadmap also includes opening a service-desk ticket from selected alerts."]
    ],
    evidence: [["Incident exercises", "changes/CR-014/"], ["Local checks and backup freshness evidence", "changes/CR-016/"], ["Planned alert-to-ticket workflow", "roadmap/#CR-029"]]
  },
  recovery: {
    intro: "Backup and recovery help the lab get a file, service or system back after a failure. The lab keeps Windows backups and a separate copy of key infrastructure settings, then checks that those copies can be used.",
    example: {
      title: "Recovering a file after something goes wrong",
      steps: [
        ["Choose a recovery point", "Find a copy from before the file was lost or changed."],
        ["Restore the file", "Recover the file from the backup to a safe location."],
        ["Verify the result", "Open the restored file and check that it contains the expected data."]
      ],
      takeaway: "A backup job creates a copy. A restore test shows whether that copy is useful."
    },
    topics: [
      ["Which recovery tools do different jobs?", "Shadow Copies help recover earlier file versions. Windows Server Backup can restore files and system settings from a recovery point. Proxmox backups cover virtual machines or host configuration, depending on the backup."],
      ["Why keep a separate copy?", "A copy on a separate recovery drive remains available if the host’s main storage is lost. Comparing a file fingerprint after the copy checks whether the files match.", ["copy"]],
      ["How can the firewall be recovered if its network is down?", "The VMware console on the physical host gives a separate way to reach Proxmox and restore the firewall. The lab checks both management and ordinary work access afterward.", ["console"]],
      ["Which limits still matter?", "The backup freshness check recovered in CR-016. The recorded backup depth was still below target and automatic retention was disabled. A dedicated backup server and stronger protection for backup copies are planned."]
    ],
    evidence: [["Windows backup and restore checks", "changes/CR-012/"], ["Recovery console and separate configuration copy", "changes/CR-016/"], ["Planned enterprise backup", "roadmap/#CR-030"]]
  },
  operations: {
    intro: "IT operations keeps track of what needs to change, why it is changing, and how the team will know it worked. A change record captures the decision and the outcome. A runbook is a set of steps someone can follow again.",
    example: {
      title: "Making a change without losing track of it",
      steps: [
        ["Write the change record", "Describe the problem, the proposed change and how to get back to the previous setup."],
        ["Make and test the change", "Follow the agreed steps and collect proof that the service works."],
        ["Record the result", "Write down what passed, what remains open, and what the next person needs to know."]
      ],
      takeaway: "The lab’s change journals show both completed checks and work that still needs attention."
    },
    topics: [
      ["What roles do change records and runbooks play?", "Change records explain decisions, tests and outcomes. Runbooks turn a known procedure into repeatable steps, such as a recovery or validation check."],
      ["How are incidents handled?", "An incident starts with a symptom and its impact. The investigation records what was tried, what the evidence showed and whether the cause was confirmed."],
      ["What will a service desk add?", "Jira is planned to track requests from intake to verification, with response targets for different priorities. Later work includes testing updates on a small group first, managing joiners and leavers, and practicing support for isolated customer sites.", ["ticket"]]
    ],
    evidence: [["Original change journals", "journals/"], ["Incident investigations", "incidents/"], ["Planned patch groups", "roadmap/#CR-018"], ["Planned service desk", "roadmap/#CR-020"], ["Planned access reviews", "roadmap/#CR-033"]]
  },
  devops: {
    intro: "DevOps makes it easier to build, test and run an application the same way each time. This is planned work for Nova Corp. The proposed lab example is a Finance reporting application with separate parts for the web page, application logic and data.",
    example: {
      title: "A planned Finance report request",
      steps: [
        ["Finance user", "An approved employee requests a report from the web page."],
        ["Application service", "The application prepares the report using the employee’s request."],
        ["Database", "PostgreSQL supplies the data to the application over an approved connection."]
      ],
      takeaway: "Each part has a job. Employees use the report page, while the application accesses the database."
    },
    topics: [
      ["What will the Linux servers do?", "The roadmap includes an Ubuntu intranet and Engineering build server, then a Rocky Linux reporting environment. The build server will provide a place to prepare and test code."],
      ["What will automated checks do?", "Continuous integration runs checks when code changes. Planned GitHub Actions checks can help catch problems before a change is used in the lab."],
      ["Where might containers help?", "A container packages an application with what it needs to run. The roadmap allows an optional Docker Compose exercise to start related parts together.", ["application"]],
      ["How will the environment be kept repeatable?", "Ansible is planned to apply reusable Linux configuration. The reporting design will also check which systems can talk to the database."]
    ],
    evidence: [["Planned Linux foundation", "roadmap/#CR-021"], ["Planned Linux provisioning", "roadmap/#CR-023"], ["Planned Finance reporting application", "roadmap/#CR-028"]]
  },
  cloud: {
    intro: "Hybrid infrastructure connects systems in the lab with online services. This is planned for Nova Corp. The goal is for selected employees to use their company identity for online work while the lab continues to manage local computers and services.",
    example: {
      title: "How a planned cloud sign-in would work",
      steps: [
        ["Lab Active Directory", "The lab selects the employee accounts that should be available online."],
        ["Microsoft Entra ID", "A sync tool copies approved identity information to Microsoft’s cloud directory."],
        ["Microsoft 365", "An employee signs in to an assigned cloud service, such as Teams."]
      ],
      takeaway: "The plan connects selected accounts to online services and separately defines which people and devices can use them."
    },
    topics: [
      ["What would Entra ID do?", "Entra ID would manage cloud sign-in. The planned sync connects selected lab accounts to the cloud directory, and the lab would check which accounts were included.", ["hybrid"]],
      ["What would Microsoft 365 add?", "The roadmap includes Exchange for email, Teams for collaboration, SharePoint for shared content and OneDrive for individual work files."],
      ["What would Intune manage?", "Intune would enroll a test device, apply company settings, check whether it meets requirements, and eventually retire it from management."],
      ["How does device security fit?", "Later planned work includes Defender, disk encryption with BitLocker, and a lost-laptop exercise."]
    ],
    evidence: [["Planned hybrid sign-in", "roadmap/#CR-024"], ["Planned Microsoft 365 services", "roadmap/#CR-025"], ["Planned device management", "roadmap/#CR-026"], ["Planned device security", "roadmap/#CR-027"]]
  }
};
