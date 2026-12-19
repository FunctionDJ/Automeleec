import os from "node:os";
import multicastDns from "multicast-dns";

const parseArgs = () => {
	const args = process.argv.slice(2);
	const values = new Map();

	for (let index = 0; index < args.length; index += 1) {
		const item = args[index];
		if (!item.startsWith("--")) {
			continue;
		}

		const key = item.slice(2);
		const value = args[index + 1];
		if (!value || value.startsWith("--")) {
			continue;
		}

		values.set(key, value);
		index += 1;
	}

	return values;
};

const argValues = parseArgs();
const hostLabel = (argValues.get("host") ?? process.env.AUTOMELEEC_MDNS_HOST ?? "am")
	.toLowerCase()
	.replaceAll(/[^a-z0-9-]+/g, "-")
	.replaceAll(/^-+|-+$/g, "") || "am";
const advertisedHost = `${hostLabel}.local`;
const serviceType = "_http._tcp.local";
const serviceInstance = `${hostLabel}._http._tcp.local`;
const port = Number.parseInt(argValues.get("port") ?? process.env.AUTOMELEEC_MDNS_PORT ?? "38082", 10);

const shouldIgnoreInterface = (interfaceName, address) => {
	if (address.startsWith("169.254.")) {
		return true;
	}

	return /vEthernet|Hyper-V|VirtualBox|Loopback|Default Switch|WSL/i.test(interfaceName);
};

const allIpv4Interfaces = Object.entries(os.networkInterfaces())
	.flatMap(([interfaceName, networkAddresses]) =>
		(networkAddresses ?? [])
			.filter((networkAddress) => networkAddress.family === "IPv4" && !networkAddress.internal)
			.map((networkAddress) => ({
				address: networkAddress.address,
				interfaceName,
			})),
	);

const explicitBindIp = argValues.get("bind-ip") ?? process.env.AUTOMELEEC_MDNS_BIND_IP;
const preferredInterface = explicitBindIp
	? allIpv4Interfaces.find((item) => item.address === explicitBindIp)
	: allIpv4Interfaces.find((item) => !shouldIgnoreInterface(item.interfaceName, item.address))
		?? allIpv4Interfaces.find((item) => !item.address.startsWith("169.254."))
		?? allIpv4Interfaces[0];

if (!preferredInterface) {
	throw new Error("No suitable IPv4 interface found for mDNS advertisement.");
}

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
	throw new Error(`Invalid port: ${port}`);
}

// Use multicast-dns directly so we have full control over the A record data.
// bonjour-service fills A records with ALL non-loopback IPs on the machine, which
// causes Android to receive and cache wrong IPs. Here we set exactly one IP with
// flush:true, which tells mDNS resolvers to discard any conflicting cached records.
const mdns = multicastDns({ interface: preferredInterface.address, reuseAddr: true });

const addressRecord = {
	name: advertisedHost,
	type: "A",
	ttl: 120,
	flush: true,
	data: preferredInterface.address,
};

const serviceTypeRecord = {
	name: "_services._dns-sd._udp.local",
	type: "PTR",
	ttl: 4500,
	data: serviceType,
};

const serviceBrowseRecord = {
	name: serviceType,
	type: "PTR",
	ttl: 120,
	data: serviceInstance,
};

const serviceRecord = {
	name: serviceInstance,
	type: "SRV",
	ttl: 120,
	flush: true,
	data: {
		port,
		target: advertisedHost,
		priority: 0,
		weight: 0,
	},
};

const textRecord = {
	name: serviceInstance,
	type: "TXT",
	ttl: 120,
	flush: true,
	data: ["path=/"],
};

const announcementRecords = [serviceTypeRecord, serviceBrowseRecord, serviceRecord, textRecord, addressRecord];

mdns.on("query", (query) => {
	const shouldAnswerServiceType = query.questions.some(
		(q) => q.name === serviceTypeRecord.name && (q.type === "PTR" || q.type === "ANY"),
	);
	const shouldAnswerBrowse = query.questions.some(
		(q) => q.name === serviceType && (q.type === "PTR" || q.type === "ANY"),
	);
	const shouldAnswerService = query.questions.some(
		(q) => q.name === serviceInstance && (q.type === "SRV" || q.type === "TXT" || q.type === "ANY"),
	);
	const shouldAnswerAddress = query.questions.some(
		(q) => q.name === advertisedHost && (q.type === "A" || q.type === "ANY"),
	);

	if (!shouldAnswerServiceType && !shouldAnswerBrowse && !shouldAnswerService && !shouldAnswerAddress) {
		return;
	}

	const answers = [];
	if (shouldAnswerServiceType) {
		answers.push(serviceTypeRecord);
	}
	if (shouldAnswerBrowse) {
		answers.push(serviceBrowseRecord);
	}
	if (shouldAnswerService) {
		answers.push(serviceRecord, textRecord);
	}
	if (shouldAnswerAddress) {
		answers.push(addressRecord);
	}

	mdns.respond({
		answers,
		additionals: [serviceRecord, textRecord, addressRecord],
	});
});

mdns.on("error", (error) => {
	console.error("mDNS error:", error);
});

const announce = () =>
	mdns.respond({
		answers: announcementRecords,
		additionals: [serviceRecord, textRecord, addressRecord],
	});
announce();
const timer = setInterval(announce, 30_000);

const ipv4Addresses = allIpv4Interfaces.map((item) => item.address);

console.log(`Advertising mDNS host: http://${advertisedHost}:${port}/`);
console.log(`mDNS bind interface: ${preferredInterface.interfaceName} (${preferredInterface.address})`);
for (const address of ipv4Addresses) {
	console.log(`Windows interface: http://${address}:${port}/`);
}

const stop = () => {
	clearInterval(timer);
	mdns.respond({
		answers: announcementRecords.map((record) => ({ ...record, ttl: 0 })),
	}, () => {
		mdns.destroy();
		process.exit(0);
	});
	setTimeout(() => process.exit(0), 1000).unref();
};

process.on("SIGINT", stop);
process.on("SIGTERM", stop);